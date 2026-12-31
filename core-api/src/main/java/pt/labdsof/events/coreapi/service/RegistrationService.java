package pt.labdsof.events.coreapi.service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.core.task.TaskExecutor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;

@Service
@Profile("postgres")
public class RegistrationService {
	private static final Logger LOG = LoggerFactory.getLogger(RegistrationService.class);
	private static final SecureRandom RANDOM = new SecureRandom();
	// Emails cost, and a confirmation link can be sent to someone who never asked for it (T13). High for one address,
	// because the students of a university can share it, on the day they all sign up.
	private static final Duration WINDOW = Duration.ofHours(1);
	private static final int EMAILS_PER_ADDRESS = 100;
	private static final int LINKS_PER_ACCOUNT = 5;

	private final JdbcClient jdbc;
	private final PasswordEncoder encoder;
	private final EmailSender emailSender;
	private final AttemptLimiter limiter;
	private final TaskExecutor background;

	RegistrationService(JdbcClient jdbc, PasswordEncoder encoder, EmailSender emailSender, AttemptLimiter limiter,
			@Qualifier("applicationTaskExecutor") TaskExecutor background) {
		this.jdbc = jdbc;
		this.encoder = encoder;
		this.emailSender = emailSender;
		this.limiter = limiter;
		this.background = background;
	}

	/**
	 * The answer is the same, and as fast, for an address that already has an account (AC5): the email is sent
	 * afterwards. {@code from} is where the request comes from, or null.
	 */
	public void signup(String name, String email, String password, String from) {
		String address = email.toLowerCase(Locale.ROOT);
		String domain = address.substring(address.lastIndexOf('@') + 1);
		UUID university = jdbc.sql("select id from core.universities where email_domain = ?")
				.param(domain).query(UUID.class).optional().orElseThrow(() ->
						ApiException.invalid("UNSUPPORTED_EMAIL_DOMAIN", "Use your host-university email address."));
		if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
			throw ApiException.invalid("INVALID_INPUT", "The password must fit within 72 UTF-8 bytes.");
		}
		limit(from);
		int created = jdbc.sql("""
				insert into core.users (id, name, school_email, password_hash, university_id, role, status)
				values (?, ?, ?, ?, ?, 'STUDENT', 'PENDING_EMAIL')
				on conflict (lower(school_email)) do nothing
				""").params(UUID.randomUUID(), name.strip(), address, encoder.encode(password), university).update();
		if (created == 1) {
			issueToken(address);
		}
	}

	public void resend(String email, String from) {
		String address = email.toLowerCase(Locale.ROOT);
		limit(from);
		limiter.take("confirm:" + address, LINKS_PER_ACCOUNT, WINDOW);
		issueToken(address);
	}

	private void limit(String from) {
		emailSender.requireAvailable();
		if (from != null) {
			limiter.take("confirm-from:" + from, EMAILS_PER_ADDRESS, WINDOW);
		}
	}

	private void issueToken(String address) {
		byte[] secret = new byte[32];
		RANDOM.nextBytes(secret);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
		// At most one a minute, so a double click doesn't make the first link useless.
		int issued = jdbc.sql("""
				insert into core.email_verification_tokens as old (user_id, token_hash, expires_at)
				select id, ?, now() + interval '30 minutes' from core.users
				where lower(school_email) = ? and status = 'PENDING_EMAIL'
				on conflict (user_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at
				where old.expires_at <= now() + interval '29 minutes'
				""").params(Digest.of(token), address).update();
		if (issued == 1) {
			background.execute(() -> send(address, token));
		}
	}

	private void send(String address, String token) {
		try {
			emailSender.sendVerification(address, token);
		} catch (RuntimeException ex) {
			// Without the address or the token. The student can ask for another link at once.
			LOG.warn("A confirmation email could not be sent: {}", ex.getClass().getSimpleName());
			jdbc.sql("delete from core.email_verification_tokens where token_hash = ?").param(Digest.of(token)).update();
		}
	}

	@Transactional
	public void verify(String token) {
		byte[] hash = Digest.of(token);
		// Lock the user first, as a password reset does. The token is checked again once it is locked.
		Optional<UUID> pending = jdbc.sql("""
				select u.id from core.users u join core.email_verification_tokens t on t.user_id = u.id
				where t.token_hash = ? and u.status = 'PENDING_EMAIL' for update of u
				""").param(hash).query(UUID.class).optional();
		if (pending.isEmpty() || jdbc.sql("""
				delete from core.email_verification_tokens where user_id = ? and token_hash = ?
				and expires_at > clock_timestamp()
				""").params(pending.get(), hash).update() != 1) {
			throw ApiException.invalid("INVALID_VERIFICATION_TOKEN", "This link is invalid or expired. Request another.");
		}
		jdbc.sql("update core.users set status = 'ACTIVE' where id = ?").param(pending.get()).update();
	}
}
