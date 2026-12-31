package pt.labdsof.events.coreapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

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
		verify(sender, never()).sendVerification(anyString(), anyString());
	}

	@Test
	void aFailedConfirmationEmailLooksTheSameAndCanBeSentAgainAtOnce() throws InterruptedException {
		doThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_UNAVAILABLE", "Try again"))
				.doNothing().when(sender).sendVerification(eq(address), anyString());
		Response failed = signup(address);
		captureToken(1);
		// The failed link is deleted, so the student doesn't have to wait a minute.
		for (int i = 0; i < 50 && confirmTokens() > 0; i++) {
			Thread.sleep(100);
		}
		assertThat(confirmTokens()).isZero();
		assertThat(signup(address)).isEqualTo(failed).extracting(Response::status).isEqualTo(202);
		assertThat(post("/resend-verification", Map.of("email", address)).status).isEqualTo(202);
		assertThat(post("/verify-email", Map.of("token", captureToken(2))).status).isEqualTo(200);
	}

	@Test
	void aSlowEmailProviderDoesNotHoldUpSignupOrTheRestOfTheApp() {
		CountDownLatch answered = new CountDownLatch(1);
		doAnswer(call -> answered.await(20, TimeUnit.SECONDS)).when(sender).sendVerification(anyString(), anyString());
		try {
			long start = System.nanoTime();
			// More than there are database connections.
			for (int i = 0; i < 6; i++) {
				assertThat(signup(UUID.randomUUID() + "@isep.ipp.pt").status).isEqualTo(202);
			}
			assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
		} finally {
			answered.countDown();
		}
	}

	@Test
	void nobodyCanBeFloodedWithConfirmationLinks() {
		for (int i = 0; i < 5; i++) {
			assertThat(post("/resend-verification", Map.of("email", address)).status).isEqualTo(202);
		}
		assertThat(post("/resend-verification", Map.of("email", address)).body).containsEntry("code", "TOO_MANY_ATTEMPTS");
	}

	@Test
	void aTextTheDatabaseCannotStoreIsRefused() {
		assertThat(post("/signup", Map.of("name", "a\0b", "email", address, "password", PASSWORD)).body)
				.containsEntry("code", "INVALID_INPUT");
	}

	private int confirmTokens() {
		return jdbc.sql("""
				select count(*) from core.email_verification_tokens t join core.users u on u.id = t.user_id where u.school_email = ?
				""").param(address).query(Integer.class).single();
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

	@Test
	void aForgottenPasswordIsReplacedOnceAndSignsOutEverywhere() {
		String old = signedIn();
		assertThat(events(old)).isEqualTo(200);
		for (int i = 0; i < 10; i++) {
			post("/login", Map.of("email", address, "password", "a-wrong-guess"));
		}
		assertThat(post("/login", credentials()).status).isEqualTo(429);

		assertThat(post("/forgot-password", Map.of("email", address.toUpperCase(java.util.Locale.ROOT))).body)
				.isEqualTo(Map.of("status", "CHECK_EMAIL"));
		String token = captureReset(1);
		assertThat(jdbc.sql("select count(*) from core.password_reset_tokens where token_hash = convert_to(?, 'UTF8')")
				.param(token).query(Integer.class).single()).isZero();
		assertThat(post("/reset-password", Map.of("token", token, "password", "é".repeat(40))).status).isEqualTo(400);
		assertThat(post("/reset-password", Map.of("token", token, "password", "a-new-password")).body)
				.containsEntry("status", "PASSWORD_CHANGED");

		assertThat(events(old)).isEqualTo(401);
		assertThat(post("/reset-password", Map.of("token", token, "password", "another-password")).body)
				.containsEntry("code", "INVALID_RESET_TOKEN");
		assertThat(post("/login", credentials()).status).isEqualTo(401);
		Response again = post("/login", Map.of("email", address, "password", "a-new-password"));
		assertThat(again.status).isEqualTo(200);
		assertThat(events((String) again.body.get("token"))).isEqualTo(200);
	}

	@Test
	void anExpiredResetLinkOrOneOfASuspendedAccountDoesNothing() {
		signedIn();
		post("/forgot-password", Map.of("email", address));
		String token = captureReset(1);
		jdbc.sql("update core.users set status = 'SUSPENDED' where school_email = ?").param(address).update();
		assertThat(post("/reset-password", Map.of("token", token, "password", "a-new-password")).status).isEqualTo(400);
		jdbc.sql("update core.users set status = 'ACTIVE' where school_email = ?").param(address).update();
		jdbc.sql("""
				update core.password_reset_tokens set expires_at = now() - interval '1 second'
				where user_id = (select id from core.users where school_email = ?)
				""").param(address).update();
		assertThat(post("/reset-password", Map.of("token", token, "password", "a-new-password")).status).isEqualTo(400);
		assertThat(post("/login", credentials()).status).isEqualTo(200);
	}

	@Test
	void theAnswerDoesNotTellWhetherThereIsAnAccountOrWhetherTheEmailWasSent() {
		Response unknown = post("/forgot-password", Map.of("email", address));
		signedIn();
		doThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_UNAVAILABLE", "Try again"))
				.doNothing().when(sender).sendPasswordReset(eq(address), anyString());
		Response failed = post("/forgot-password", Map.of("email", address));
		captureReset(1);
		// The failed link is deleted, so the student doesn't have to wait a minute.
		org.assertj.core.api.Assertions.assertThatCode(() -> {
			for (int i = 0; i < 50 && resetTokens() > 0; i++) {
				Thread.sleep(100);
			}
		}).doesNotThrowAnyException();
		assertThat(resetTokens()).isZero();
		Response sent = post("/forgot-password", Map.of("email", address));
		assertThat(java.util.List.of(failed, sent)).containsOnly(unknown);
		captureReset(2);
		assertThat(post("/forgot-password", Map.of("email", address)).status).isEqualTo(429);
	}

	@Test
	void aResetAlsoConfirmsTheEmailAndDemoAccountsGetNoLink() {
		signup(address);
		post("/forgot-password", Map.of("email", address));
		assertThat(post("/reset-password", Map.of("token", captureReset(1), "password", "a-new-password")).status).isEqualTo(200);
		assertThat(post("/login", Map.of("email", address, "password", "a-new-password")).status).isEqualTo(200);
		assertThat(post("/verify-email", Map.of("token", captureToken(1))).status).isEqualTo(400);

		String demo = UUID.randomUUID() + "@uni-demo.pt";
		jdbc.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status)
				values (gen_random_uuid(), 'Demo', ?, 'x', 'STUDENT', 'ACTIVE')
				""").param(demo).update();
		assertThat(post("/forgot-password", Map.of("email", demo)).status).isEqualTo(202);
		assertThat(jdbc.sql("""
				select count(*) from core.password_reset_tokens t join core.users u on u.id = t.user_id where u.school_email = ?
				""").param(demo).query(Integer.class).single()).isZero();
		verify(sender, never()).sendPasswordReset(eq(demo), anyString());
	}

	private int resetTokens() {
		return jdbc.sql("""
				select count(*) from core.password_reset_tokens t join core.users u on u.id = t.user_id where u.school_email = ?
				""").param(address).query(Integer.class).single();
	}

	/** A confirmed student, and the token of their login. */
	private String signedIn() {
		signup(address);
		post("/verify-email", Map.of("token", captureToken(1)));
		return (String) post("/login", credentials()).body.get("token");
	}

	private int events(String bearer) {
		return RestClient.create("http://localhost:" + port + "/api/v1/me").get().headers(h -> h.setBearerAuth(bearer))
				.<Integer>exchange((req, res) -> res.getStatusCode().value());
	}

	private String captureReset(int calls) {
		ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
		verify(sender, timeout(5000).times(calls)).sendPasswordReset(eq(address), captor.capture());
		return captor.getValue();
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
		verify(sender, timeout(5000).times(calls)).sendVerification(eq(address), captor.capture());
		return captor.getValue();
	}

	private Response post(String path, Object data) {
		return http.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(data)
				.exchange((req, res) -> new Response(res.getStatusCode().value(), res.bodyTo(JSON)));
	}

	record Response(int status, Map<String, Object> body) { }
}
