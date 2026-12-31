package pt.labdsof.events.coreapi.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.AccountStatus;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.store.UserStore;

/** Login (F1, ADR-010), how long it lasts (ADR-022) and how often it can be tried (NFR6). */
@Service
public class AuthService {

	/** The claim with the user's session version. A token without it is from before ADR-022 and counts as version 0. */
	public static final String VERSION_CLAIM = "ver";

	private static final Duration WINDOW = Duration.ofMinutes(15);
	private static final int WRONG_PER_ACCOUNT = 10;
	// High, because the students of a university can share one address.
	private static final int WRONG_PER_ADDRESS = 100;

	private final UserStore users;
	private final PasswordEncoder passwordEncoder;
	private final JwtEncoder jwtEncoder;
	private final Duration ttl;
	private final Duration rememberedTtl;
	private final Duration moderatorTtl;
	private final AttemptLimiter limiter;
	private final Clock clock;
	// Compared against when the email is unknown, so both cases take the same time.
	private final String dummyHash;

	public AuthService(UserStore users, PasswordEncoder passwordEncoder, JwtEncoder jwtEncoder,
			@Value("${app.jwt.ttl}") Duration ttl, @Value("${app.jwt.ttl-remembered}") Duration rememberedTtl,
			@Value("${app.jwt.ttl-moderator}") Duration moderatorTtl, AttemptLimiter limiter, Clock clock) {
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.jwtEncoder = jwtEncoder;
		this.ttl = ttl;
		this.rememberedTtl = rememberedTtl;
		this.moderatorTtl = moderatorTtl;
		this.limiter = limiter;
		this.clock = clock;
		this.dummyHash = passwordEncoder.encode("not-a-real-password");
	}

	public record Token(String token, String role, Instant expiresAt) {
	}

	private static String accountKey(String email) {
		return "login:" + email.toLowerCase(Locale.ROOT);
	}

	/** After a password reset, whoever owns the account can sign in at once. */
	public void forgetWrongPasswords(String email) {
		limiter.clear(accountKey(email));
	}

	/**
	 * Only wrong passwords count for the limits, for addresses without an account too, so the answer doesn't tell which
	 * exist. {@code address} is where the request comes from, or null if that isn't known.
	 */
	public Token login(String email, String password, boolean remember, String address) {
		String addressKey = "login-from:" + address;
		if (address != null) {
			limiter.take(addressKey, WRONG_PER_ADDRESS, WINDOW);
		}
		limiter.take(accountKey(email), WRONG_PER_ACCOUNT, WINDOW);
		Optional<User> user = users.findByEmail(email);
		boolean passwordMatches = passwordEncoder.matches(password, user.map(User::passwordHash).orElse(dummyHash));
		if (user.isEmpty() || !passwordMatches) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Wrong email or password");
		}
		limiter.clear(accountKey(email));
		limiter.giveBack(addressKey);
		if (user.get().status() == AccountStatus.SUSPENDED) {
			throw ApiException.forbidden("ACCOUNT_SUSPENDED", "A moderator suspended this account, so you can’t sign in.");
		}
		if (!user.get().isActive()) {
			throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE", "This account is not active");
		}

		Instant now = clock.instant();
		Instant expiresAt = now.plus(lifetime(user.get().role(), remember));
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.issuer("core-api")
			.subject(user.get().id().toString())
			.issuedAt(now)
			.expiresAt(expiresAt)
			.claim("role", user.get().role().name())
			.claim(VERSION_CLAIM, user.get().sessionVersion())
			.build();
		String token = jwtEncoder
			.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
		return new Token(token, user.get().role().name(), expiresAt);
	}

	/** Moderators see ID cards and reports, so they always sign in again after a short time. */
	private Duration lifetime(Role role, boolean remember) {
		if (role == Role.MODERATOR) {
			return moderatorTtl;
		}
		return remember ? rememberedTtl : ttl;
	}

}
