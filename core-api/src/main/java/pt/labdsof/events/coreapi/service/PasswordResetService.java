package pt.labdsof.events.coreapi.service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;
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

/** Choosing a new password through a link sent to the school email (F31, ADR-022). */
@Service
@Profile("postgres")
public class PasswordResetService {
	private static final Logger LOG = LoggerFactory.getLogger(PasswordResetService.class);
	private static final SecureRandom RANDOM = new SecureRandom();
	// Emails cost: the provider's daily limit is shared with sign-up and the notifications.
	private static final Duration WINDOW = Duration.ofHours(1);
	private static final int LINKS_PER_ACCOUNT = 3;
	private static final int LINKS_PER_ADDRESS = 20;

	private final JdbcClient jdbc;
	private final PasswordEncoder encoder;
	private final EmailSender emails;
	private final AttemptLimiter limiter;
	private final AuthService auth;
	private final TaskExecutor background;

	PasswordResetService(JdbcClient jdbc, PasswordEncoder encoder, EmailSender emails, AttemptLimiter limiter,
			AuthService auth, @Qualifier("applicationTaskExecutor") TaskExecutor background) {
		this.jdbc = jdbc;
		this.encoder = encoder;
		this.emails = emails;
		this.limiter = limiter;
		this.auth = auth;
		this.background = background;
	}

	/**
	 * Sends a link if there is an account. The caller gets the same answer if there is none (AC5), and doesn't wait for
	 * the email: it is sent afterwards, and a failure is only logged. {@code from} is where the request comes from, or null.
	 */
	public void request(String email, String from) {
		String address = email.toLowerCase(Locale.ROOT);
		emails.requireAvailable();
		if (from != null) {
			limiter.take("reset-from:" + from, LINKS_PER_ADDRESS, WINDOW);
		}
		limiter.take("reset:" + address, LINKS_PER_ACCOUNT, WINDOW);
		byte[] secret = new byte[32];
		RANDOM.nextBytes(secret);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
		// At most one a minute, so a double click doesn't make the first link useless. The demo accounts have no inbox.
		int issued = jdbc.sql("""
				insert into core.password_reset_tokens as old (user_id, token_hash, expires_at)
				select id, ?, now() + interval '30 minutes' from core.users
				where lower(school_email) = ? and status in ('ACTIVE', 'PENDING_EMAIL')
					and school_email not like '%@uni-demo.pt'
				on conflict (user_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at
				where old.expires_at <= now() + interval '29 minutes'
				""").params(Digest.of(token), address).update();
		if (issued == 1) {
			background.execute(() -> send(address, token));
		}
	}

	private void send(String address, String token) {
		try {
			emails.sendPasswordReset(address, token);
		} catch (RuntimeException ex) {
			// Without the address or the token. The student can ask again at once.
			LOG.warn("A password reset email could not be sent: {}", ex.getClass().getSimpleName());
			jdbc.sql("delete from core.password_reset_tokens where token_hash = ?").param(Digest.of(token)).update();
		}
	}

	/**
	 * Uses the link once, and signs the account out everywhere. The link proves who owns the address, so an account that
	 * was never confirmed is confirmed too.
	 */
	@Transactional
	public void reset(String token, String password) {
		if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
			throw ApiException.invalid("INVALID_INPUT", "The password must fit within 72 UTF-8 bytes.");
		}
		record Owner(UUID id, String email) { }
		byte[] hash = Digest.of(token);
		// The user is locked first, as when an email is confirmed. The token is checked again once it is.
		Owner owner = jdbc.sql("""
				select u.id, u.school_email from core.users u join core.password_reset_tokens t on t.user_id = u.id
				where t.token_hash = ? and u.status in ('ACTIVE', 'PENDING_EMAIL') for update of u
				""").param(hash).query((rs, row) -> new Owner(rs.getObject(1, UUID.class), rs.getString(2))).optional()
				.orElseThrow(PasswordResetService::invalidLink);
		if (jdbc.sql("""
				delete from core.password_reset_tokens where user_id = ? and token_hash = ? and expires_at > clock_timestamp()
				""").params(owner.id(), hash).update() != 1) {
			throw invalidLink();
		}
		jdbc.sql("delete from core.email_verification_tokens where user_id = ?").param(owner.id()).update();
		jdbc.sql("""
				update core.users set password_hash = ?, status = 'ACTIVE', session_version = session_version + 1 where id = ?
				""").params(encoder.encode(password), owner.id()).update();
		auth.forgetWrongPasswords(owner.email());
	}

	private static ApiException invalidLink() {
		return ApiException.invalid("INVALID_RESET_TOKEN", "This link is invalid or expired. Ask for another.");
	}
}
