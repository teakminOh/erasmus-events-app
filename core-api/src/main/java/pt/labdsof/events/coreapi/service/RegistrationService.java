package pt.labdsof.events.coreapi.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;

@Service
@Profile("postgres")
public class RegistrationService {
	private static final SecureRandom RANDOM = new SecureRandom();
	private final JdbcClient jdbc;
	private final PasswordEncoder encoder;
	private final EmailSender emailSender;

	RegistrationService(JdbcClient jdbc, PasswordEncoder encoder, EmailSender emailSender) {
		this.jdbc = jdbc;
		this.encoder = encoder;
		this.emailSender = emailSender;
	}

	@Transactional
	public void signup(String name, String email, String password) {
		String address = email.toLowerCase(Locale.ROOT);
		String domain = address.substring(address.lastIndexOf('@') + 1);
		UUID university = jdbc.sql("select id from core.universities where email_domain = ?")
				.param(domain).query(UUID.class).optional().orElseThrow(() ->
						ApiException.invalid("UNSUPPORTED_EMAIL_DOMAIN", "Use your host-university email address."));
		if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
			throw ApiException.invalid("INVALID_INPUT", "The password must fit within 72 UTF-8 bytes.");
		}
		UUID id = UUID.randomUUID();
		int created = jdbc.sql("""
				insert into core.users (id, name, school_email, password_hash, university_id, role, status)
				values (?, ?, ?, ?, ?, 'STUDENT', 'PENDING_EMAIL')
				on conflict (lower(school_email)) do nothing
				""").params(id, name.strip(), address, encoder.encode(password), university).update();
		if (created == 1) {
			issueToken(id, address);
		}
	}

	@Transactional
	public void resend(String email) {
		String address = email.toLowerCase(Locale.ROOT);
		Optional<UUID> pending = jdbc.sql("""
				select id from core.users where lower(school_email) = ? and status = 'PENDING_EMAIL' for update
				""").param(address).query(UUID.class).optional();
		pending.ifPresent(id -> issueToken(id, address));
	}

	private void issueToken(UUID id, String address) {
		byte[] secret = new byte[32];
		RANDOM.nextBytes(secret);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
		// The user lock serialises resends. A one-minute cooldown limits repeated email delivery.
		int issued = jdbc.sql("""
				insert into core.email_verification_tokens as old (user_id, token_hash, expires_at)
				values (?, ?, now() + interval '30 minutes')
				on conflict (user_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at
				where old.expires_at <= now() + interval '29 minutes'
				""").params(id, digest(token)).update();
		if (issued == 1) {
			emailSender.sendVerification(address, token);
		}
	}

	@Transactional
	public void verify(String token) {
		byte[] hash = digest(token);
		// Acquire the user lock first, just as resend does. Recheck the token after obtaining the lock.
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

	private static byte[] digest(String token) {
		try {
			return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
		} catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 unavailable", ex);
		}
	}
}
