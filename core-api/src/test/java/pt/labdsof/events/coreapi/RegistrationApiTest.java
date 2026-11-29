package pt.labdsof.events.coreapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.service.EmailSender;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class RegistrationApiTest {
	private static final String PASSWORD = "registration-test-password";
	private static final ParameterizedTypeReference<Map<String, Object>> JSON = new ParameterizedTypeReference<>() { };
	@LocalServerPort
	int port;
	@Autowired
	JdbcClient jdbc;
	@MockitoBean
	EmailSender sender;
	private RestClient http;
	private String address;

	@BeforeEach
	void setup() {
		http = RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1/auth").build();
		address = UUID.randomUUID() + "@isep.ipp.pt";
	}

	@Test
	void studentCanVerifyOnceAndSignIn() {
		Response registered = signup(address.toUpperCase(java.util.Locale.ROOT));
		assertThat(registered.status).isEqualTo(202);
		assertThat(registered.body).containsEntry("status", "CHECK_EMAIL");
		assertThat(post("/login", credentials()).body).containsEntry("code", "ACCOUNT_NOT_ACTIVE");
		assertThat(signup(address).status).isEqualTo(202);
		String token = captureToken(1);
		assertThat(post("/verify-email", Map.of("token", token)).body).containsEntry("status", "VERIFIED");
		assertThat(post("/verify-email", Map.of("token", token)).body).containsEntry("code", "INVALID_VERIFICATION_TOKEN");
		assertThat(post("/login", credentials()).body).containsKey("token");
	}

	@Test
	void resendReplacesExpiredTokenAndHonoursCooldown() {
		signup(address);
		String original = captureToken(1);
		assertThat(post("/resend-verification", Map.of("email", address)).status).isEqualTo(202);
		verify(sender, times(1)).sendVerification(eq(address), anyString());
		jdbc.sql("""
				update core.email_verification_tokens set expires_at = now() - interval '1 minute'
				where user_id = (select id from core.users where school_email = ?)
				""").param(address).update();
		assertThat(post("/verify-email", Map.of("token", original)).status).isEqualTo(400);
		assertThat(post("/resend-verification", Map.of("email", address)).status).isEqualTo(202);
		String replacement = captureToken(2);
		assertThat(post("/verify-email", Map.of("token", original)).status).isEqualTo(400);
		assertThat(post("/verify-email", Map.of("token", replacement)).status).isEqualTo(200);
	}

	@Test
	void rejectsUnsupportedDomainAndAcknowledgesUnknownResend() {
		assertThat(signup("student@isep.ipp.pt.example.org").body).containsEntry("code", "UNSUPPORTED_EMAIL_DOMAIN");
		assertThat(post("/resend-verification", Map.of("email", address)).status).isEqualTo(202);
		verifyNoInteractions(sender);
	}

	@Test
	void deliveryFailureLeavesSignupRetryable() {
		doThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_UNAVAILABLE", "Try again"))
				.doNothing().when(sender).sendVerification(eq(address), anyString());
		assertThat(signup(address).status).isEqualTo(503);
		assertThat(signup(address).status).isEqualTo(202);
		assertThat(post("/verify-email", Map.of("token", captureToken(2))).status).isEqualTo(200);
	}

	@Test
	void verifiedStudentCanSaveAndReadMobilityDetailsAtomically() {
		signup(address);
		post("/verify-email", Map.of("token", captureToken(1)));
		String bearer = (String) post("/login", credentials()).body().get("token");
		RestClient profile = RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1/me")
				.requestFactory(new JdkClientHttpRequestFactory())
				.defaultHeaders(h -> h.setBearerAuth(bearer)).build();
		UUID approved = category(true);
		UUID pending = category(false);
		Map<String, Object> input = Map.of("arrivalDate", "2027-01-10", "departureDate", "2028-01-10",
				"interests", java.util.List.of(approved));
		assertThat(patch(profile, input).status).isEqualTo(200);
		assertThat(patch(profile, Map.of("departureDate", "2028-01-11")).body)
				.containsEntry("code", "INVALID_MOBILITY_DATES");
		assertThat(patch(profile, Map.of("arrivalDate", "2027-02-10", "interests", java.util.List.of(pending))).body)
				.containsEntry("code", "INVALID_INTERESTS");
		Map<String, Object> saved = profile.get().retrieve().body(JSON);
		assertThat(saved).containsEntry("arrivalDate", "2027-01-10").containsEntry("departureDate", "2028-01-10")
				.containsEntry("interests", java.util.List.of(approved.toString())).doesNotContainKey("passwordHash");
		assertThat(patch(profile, Map.of("interests", java.util.List.of())).body)
				.containsEntry("interests", java.util.List.of()).containsEntry("departureDate", "2028-01-10");
	}

	private UUID category(boolean approved) {
		UUID id = UUID.randomUUID();
		jdbc.sql("insert into core.categories (id, name, approved) values (?, ?, ?)")
				.params(id, id.toString(), approved).update();
		return id;
	}

	private Response patch(RestClient profile, Object body) {
		return profile.method(HttpMethod.PATCH).contentType(MediaType.APPLICATION_JSON).body(body)
				.exchange((req, res) -> new Response(res.getStatusCode().value(), res.bodyTo(JSON)));
	}

	private Map<String, String> credentials() {
		return Map.of("email", address, "password", PASSWORD);
	}

	private Response signup(String email) {
		return post("/signup", Map.of("name", "Test Student", "email", email, "password", PASSWORD));
	}

	private String captureToken(int calls) {
		ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
		verify(sender, times(calls)).sendVerification(eq(address), captor.capture());
		return captor.getValue();
	}

	private Response post(String path, Object data) {
		return http.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(data)
				.exchange((req, res) -> new Response(res.getStatusCode().value(), res.bodyTo(JSON)));
	}

	record Response(int status, Map<String, Object> body) { }
}
