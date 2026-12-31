package pt.labdsof.events.coreapi.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import pt.labdsof.events.coreapi.store.UserStore;

/**
 * Authentication and roles in the Core API (ADR-010): the Core API issues an HS256 JWT at login and
 * checks it, and the role in it, on every call except {@code /auth}, the health check and {@code /internal}.
 */
@Configuration
public class SecurityConfig {

	private static final RequestMatcher INTERNAL = PathPatternRequestMatcher.withDefaults().matcher("/internal/**");

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, UserStore users,
			@Value("${app.cors.allowed-origins}") List<String> allowedOrigins,
			@Value("${app.internal.secret}") String internalSecret) throws Exception {
		DefaultBearerTokenResolver userTokens = new DefaultBearerTokenResolver();
		http.csrf(csrf -> csrf.disable())
			.cors(cors -> cors.configurationSource(corsSource(allowedOrigins)))
			.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.authorizeHttpRequests(auth -> auth
				.requestMatchers("/actuator/health/**", "/actuator/info").permitAll()
				.requestMatchers(HttpMethod.GET, "/v3/api-docs", "/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**").permitAll()
				.requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/signup",
						"/api/v1/auth/resend-verification", "/api/v1/auth/verify-email",
						"/api/v1/auth/forgot-password", "/api/v1/auth/reset-password").permitAll()
				.requestMatchers("/api/v1/**").hasAnyRole("STUDENT", "ORGANISER", "MODERATOR")
				.requestMatchers("/actuator/prometheus").hasRole("MODERATOR")
				.requestMatchers(INTERNAL).access(internalCall(internalSecret))
				.anyRequest().denyAll())
			.oauth2ResourceServer(oauth -> oauth
				// The internal secret is not a JWT, and a user's token means nothing on /internal.
				.bearerTokenResolver(request -> INTERNAL.matches(request) ? null : userTokens.resolve(request))
				.jwt(jwt -> jwt.jwtAuthenticationConverter(roleConverter()))
				.authenticationEntryPoint(jsonError(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Log in first")))
			.addFilterAfter(new AccountStatusFilter(users), BearerTokenAuthenticationFilter.class)
			.exceptionHandling(e -> e
				.authenticationEntryPoint(jsonError(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Log in first"))
				.accessDeniedHandler(accessDenied()))
			.httpBasic(b -> b.disable())
			.formLogin(f -> f.disable());
		return http.build();
	}

	@Bean
	SecretKey jwtKey(@Value("${app.jwt.secret}") String secret) {
		byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
		if (bytes.length < 32) {
			throw new IllegalStateException("JWT_SECRET must be at least 32 bytes");
		}
		return new SecretKeySpec(bytes, "HmacSHA256");
	}

	@Bean
	JwtDecoder jwtDecoder(SecretKey jwtKey) {
		return NimbusJwtDecoder.withSecretKey(jwtKey).macAlgorithm(MacAlgorithm.HS256).build();
	}

	@Bean
	JwtEncoder jwtEncoder(SecretKey jwtKey) {
		return NimbusJwtEncoder.withSecretKey(jwtKey).algorithm(MacAlgorithm.HS256).build();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	/**
	 * {@code /internal} is only for our own functions (ADR-012): it takes the internal-call secret and never a user's
	 * token. Without a configured secret it refuses every call.
	 */
	private static AuthorizationManager<RequestAuthorizationContext> internalCall(String secret) {
		if (!secret.isEmpty() && secret.getBytes(StandardCharsets.UTF_8).length < 32) {
			throw new IllegalStateException("INTERNAL_CALL_SECRET must be at least 32 bytes");
		}
		byte[] expected = ("Bearer " + secret).getBytes(StandardCharsets.UTF_8);
		return (user, call) -> {
			String sent = call.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
			return new AuthorizationDecision(!secret.isEmpty() && sent != null
					&& MessageDigest.isEqual(expected, sent.getBytes(StandardCharsets.UTF_8)));
		};
	}

	private static JwtAuthenticationConverter roleConverter() {
		JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
		authorities.setAuthoritiesClaimName("role");
		authorities.setAuthorityPrefix("ROLE_");
		JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
		converter.setJwtGrantedAuthoritiesConverter(authorities);
		return converter;
	}

	private static CorsConfigurationSource corsSource(List<String> allowedOrigins) {
		CorsConfiguration cors = new CorsConfiguration();
		cors.setAllowedOrigins(allowedOrigins);
		cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Request-Id"));
		cors.setExposedHeaders(List.of("X-Request-Id"));
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", cors);
		return source;
	}

	private static AuthenticationEntryPoint jsonError(HttpStatus status, String code, String message) {
		return (request, response, ex) -> writeError(response, status, code, message);
	}

	private static AccessDeniedHandler accessDenied() {
		return (request, response, ex) -> writeError(response, HttpStatus.FORBIDDEN, "FORBIDDEN",
				"Your role cannot do this");
	}

	static void writeError(HttpServletResponse response, HttpStatus status, String code, String message)
			throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.getWriter().write("{\"code\":\"" + code + "\",\"message\":\"" + message + "\"}");
	}

}
