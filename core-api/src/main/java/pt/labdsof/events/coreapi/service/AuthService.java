package pt.labdsof.events.coreapi.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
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
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.store.UserStore;

/**
 * Login (F1, ADR-010). Sign-up and email verification come later; ADR-010 allows a simple login first, against
 * the demo accounts.
 */
@Service
public class AuthService {

	private final UserStore users;
	private final PasswordEncoder passwordEncoder;
	private final JwtEncoder jwtEncoder;
	private final Duration ttl;
	private final Clock clock;
	// Compared against when the email is unknown, so both cases take the same time.
	private final String dummyHash;

	public AuthService(UserStore users, PasswordEncoder passwordEncoder, JwtEncoder jwtEncoder,
			@Value("${app.jwt.ttl}") Duration ttl, Clock clock) {
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.jwtEncoder = jwtEncoder;
		this.ttl = ttl;
		this.clock = clock;
		this.dummyHash = passwordEncoder.encode("not-a-real-password");
	}

	public record Token(String token, String role, Instant expiresAt) {
	}

	public Token login(String email, String password) {
		Optional<User> user = users.findByEmail(email);
		boolean passwordMatches = passwordEncoder.matches(password, user.map(User::passwordHash).orElse(dummyHash));
		if (user.isEmpty() || !passwordMatches) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Wrong email or password");
		}
		if (!user.get().isActive()) {
			throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE", "This account is not active");
		}

		Instant now = clock.instant();
		Instant expiresAt = now.plus(ttl);
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.issuer("core-api")
			.subject(user.get().id().toString())
			.issuedAt(now)
			.expiresAt(expiresAt)
			.claim("role", user.get().role().name())
			.build();
		String token = jwtEncoder
			.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
		return new Token(token, user.get().role().name(), expiresAt);
	}

}
