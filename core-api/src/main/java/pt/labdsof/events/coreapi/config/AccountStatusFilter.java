package pt.labdsof.events.coreapi.config;

import java.io.IOException;
import java.util.Optional;
import java.util.UUID;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

import pt.labdsof.events.coreapi.common.ApiExceptionHandler;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.service.AuthService;
import pt.labdsof.events.coreapi.store.UserStore;

/**
 * AC4 in 09-security-privacy.md: a suspended or deleted account, one whose role changed, or one whose password was
 * reset, is signed out on its next request, not only when its token expires (up to 30 days later). Runs after the JWT
 * is checked; one lookup of the user by id per request.
 */
final class AccountStatusFilter extends OncePerRequestFilter {

	private final UserStore users;

	AccountStatusFilter(UserStore users) {
		this.users = users;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		try {
			if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken auth
					&& !isCurrent(auth.getToken())) {
				SecurityContextHolder.clearContext();
				SecurityConfig.writeError(response, HttpStatus.UNAUTHORIZED, "ACCOUNT_NOT_ACTIVE",
						"This account is no longer active, or its role or password changed. Sign in again.");
				return;
			}
		} catch (DataAccessException ex) {
			// Without the database nobody gets in, but it isn't the user's fault, as a 401 or 403 would say.
			SecurityContextHolder.clearContext();
			SecurityConfig.writeError(response, HttpStatus.SERVICE_UNAVAILABLE, ApiExceptionHandler.BUSY.code(),
					ApiExceptionHandler.BUSY.message());
			return;
		}
		chain.doFilter(request, response);
	}

	private boolean isCurrent(Jwt token) {
		return id(token.getSubject()).flatMap(users::findById)
			.filter(User::isActive)
			.filter(user -> user.role().name().equals(token.getClaimAsString("role")))
			.filter(user -> user.sessionVersion() == version(token))
			.isPresent();
	}

	private static long version(Jwt token) {
		return token.getClaim(AuthService.VERSION_CLAIM) instanceof Number version ? version.longValue() : 0;
	}

	private static Optional<UUID> id(String subject) {
		if (subject == null) {
			return Optional.empty();
		}
		try {
			return Optional.of(UUID.fromString(subject));
		} catch (IllegalArgumentException e) {
			return Optional.empty();
		}
	}

}
