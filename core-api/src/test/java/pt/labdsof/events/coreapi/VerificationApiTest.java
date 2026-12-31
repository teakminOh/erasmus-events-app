package pt.labdsof.events.coreapi;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.service.AuthService;
import pt.labdsof.events.coreapi.service.IdCardStorage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class VerificationApiTest {
	private static final ParameterizedTypeReference<Map<String, Object>> JSON = new ParameterizedTypeReference<>() { };
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@MockitoBean IdCardStorage storage;
	@LocalServerPort int port;

	private record Actor(UUID id, String token) { }
	private Actor actor(String role) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		db.sql("insert into core.users(id,name,school_email,password_hash,role,status) values(?,?,?,?,?,'ACTIVE')")
				.param(id).param("Synthetic").param(email).param(encoder.encode("synthetic-password")).param(role).update();
		return new Actor(id, auth.login(email, "synthetic-password", false, null).token());
	}

	private RestClient.RequestBodySpec call(Actor who, HttpMethod method, String path) {
		return RestClient.create("http://localhost:" + port + "/api/v1/verification-requests")
				.method(method).uri(path).headers(h -> h.setBearerAuth(who.token())).contentType(MediaType.APPLICATION_JSON);
	}

	private Map<String, Object> pending(Actor moderator, UUID id) {
		return call(moderator, HttpMethod.GET, "?status=PENDING").retrieve()
				.body(new ParameterizedTypeReference<List<Map<String, Object>>>() { })
				.stream().filter(request -> request.get("id").equals(id.toString())).findFirst().orElseThrow();
	}

	private int status(RestClient.RequestHeadersSpec<?> request) {
		return request.exchange((req, res) -> res.getStatusCode().value());
	}

	@Test
	void approvalRequiresExclusiveReviewAndRemovesPhoto() {
		Actor student = actor("STUDENT");
		Actor reviewer = actor("MODERATOR");
		Actor other = actor("MODERATOR");
		// Storage signs uploads on its own connection, so the request must already be committed.
		when(storage.upload(any())).thenAnswer(call -> db.sql("select 1 from core.verification_requests where id=?")
				.param(call.getArgument(0, UUID.class)).query(Integer.class).optional()
				.map(found -> "https://example.invalid/upload").orElseThrow());
		Map<String, Object> created = call(student, HttpMethod.POST, "").body(Map.of("organisationName", "Society"))
				.retrieve().body(JSON);
		UUID id = UUID.fromString((String) created.get("id"));
		// The moderator sees whose request it is, and whether its photo arrived (Storage records that).
		assertThat(pending(reviewer, id)).containsEntry("applicantName", "Synthetic").containsEntry("hasPhoto", false);
		db.sql("update core.verification_requests set photo_at = now() where id = ?").param(id).update();
		assertThat(pending(reviewer, id)).containsEntry("hasPhoto", true);
		String card = "/" + id + "/id-card-url";
		String decision = "/" + id + "/decision";
		when(storage.read(id)).thenReturn("https://example.invalid/short-lived");
		assertThat(status(call(student, HttpMethod.GET, "?status=PENDING"))).isEqualTo(403);
		assertThat(status(call(student, HttpMethod.GET, card))).isEqualTo(403);
		assertThat(status(call(student, HttpMethod.POST, decision).body(Map.of("decision", "APPROVED")))).isEqualTo(403);
		assertThat(status(call(reviewer, HttpMethod.POST, decision).body(Map.of("decision", "APPROVED")))).isEqualTo(409);
		assertThat(status(call(reviewer, HttpMethod.GET, card))).isEqualTo(200);
		assertThat(status(call(other, HttpMethod.GET, card))).isEqualTo(403);
		assertThat(status(call(reviewer, HttpMethod.POST, decision).body(Map.of("decision", "APPROVED")))).isEqualTo(204);
		verify(storage).delete(id);
		assertThat(db.sql("select role from core.users where id=?").param(student.id()).query(String.class).single())
				.isEqualTo("ORGANISER");
		assertThat(status(call(reviewer, HttpMethod.GET, card))).isEqualTo(409);
	}

	@Test
	void applicantSeesRejectionAndCleanupCanBeRetried() {
		Actor student = actor("STUDENT");
		Actor reviewer = actor("MODERATOR");
		when(storage.upload(any())).thenReturn("https://example.invalid/upload");
		UUID id = UUID.fromString((String) call(student, HttpMethod.POST, "").body(Map.of())
				.retrieve().body(JSON).get("id"));
		String path = "/" + id + "/decision";
		assertThat(status(call(reviewer, HttpMethod.POST, path).body(Map.of("decision", "REJECTED")))).isEqualTo(400);
		Map<String, String> rejection = Map.of("decision", "REJECTED", "reason", "Photo unreadable");
		doThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CARD_STORAGE_UNAVAILABLE", "Try again"))
				.doNothing().when(storage).delete(id);
		assertThat(status(call(reviewer, HttpMethod.POST, path).body(rejection))).isEqualTo(503);
		assertThat(db.sql("select cleanup_pending from core.verification_requests where id=?").param(id)
				.query(Boolean.class).single()).isTrue();
		assertThat(status(call(reviewer, HttpMethod.POST, path).body(rejection))).isEqualTo(204);
		assertThat(call(student, HttpMethod.GET, "/mine").retrieve().body(String.class)).contains("Photo unreadable");
		assertThat(db.sql("select cleanup_pending from core.verification_requests where id=?").param(id)
				.query(Boolean.class).single()).isFalse();
	}
}
