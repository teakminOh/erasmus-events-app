package pt.labdsof.events.coreapi;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.service.AuthService;

/** Synthetic students who say hi, become friends and write to each other, against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
abstract class StudentsApiTest {
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@LocalServerPort int port;

	record Actor(UUID id, String token) { }

	@BeforeEach
	void nobodyListed() {
		// The list of people stops at 20, so students of other tests could push the expected one out.
		db.sql("update core.student_profiles set discoverable = false").update();
	}

	Actor student(String name, boolean discoverable) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		LocalDate today = LocalDate.now();
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status, university_id, arrival_date,
					departure_date) values (?, ?, ?, ?, 'STUDENT', 'ACTIVE',
					(select id from core.universities where email_domain = 'isep.ipp.pt'), ?, ?)
				""").params(id, name, email, encoder.encode("synthetic-password"), today, today.plusDays(60)).update();
		db.sql("insert into core.student_profiles (user_id, discoverable) values (?, ?)").params(id, discoverable).update();
		return new Actor(id, auth.login(email, "synthetic-password", false, null).token());
	}

	UUID event(Actor organiser, String status) {
		UUID id = UUID.randomUUID();
		UUID category = UUID.randomUUID();
		db.sql("insert into core.categories (id, name, approved) values (?, ?, true)").params(category, "C " + category).update();
		Instant start = Instant.now().plus(3, ChronoUnit.DAYS);
		db.sql("""
				insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status)
				values (?, ?, ?, 'Synthetic place', 'Hike', ?, ?, 0, ?)
				""").params(id, organiser.id(), category, java.sql.Timestamp.from(start),
						java.sql.Timestamp.from(start.plus(2, ChronoUnit.HOURS)), status).update();
		return id;
	}

	@SuppressWarnings("rawtypes")
	ResponseEntity<Map> call(Actor actor, HttpMethod method, String path, Object body) {
		RestClient.RequestBodySpec spec = RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1")
				.defaultStatusHandler(status -> true, (request, response) -> { }).build()
				.method(method).uri(path).headers(h -> h.setBearerAuth(actor.token()));
		return (body == null ? spec : spec.contentType(MediaType.APPLICATION_JSON).body(body)).retrieve().toEntity(Map.class);
	}

	int status(Actor actor, HttpMethod method, String path, Object body) {
		return call(actor, method, path, body).getStatusCode().value();
	}

	int hi(Actor from, Actor to, String message, UUID event) {
		return hi(from, to, message, event, null);
	}

	/** {@code prompt}: the answer on the other student's profile that this replies to (F29). */
	int hi(Actor from, Actor to, String message, UUID event, String prompt) {
		Map<String, Object> body = new HashMap<>();
		body.put("prompt", prompt);
		body.put("userId", to.id());
		body.put("message", message);
		body.put("eventId", event);
		return status(from, HttpMethod.POST, "/friends/requests", body);
	}

	@SuppressWarnings("unchecked")
	List<Map<String, Object>> list(Actor actor, String key) {
		return (List<Map<String, Object>>) call(actor, HttpMethod.GET, "/friends", null).getBody().get(key);
	}

	int answer(Actor me, Actor from, String answer) {
		return status(me, HttpMethod.POST, "/friends/requests/" + from.id() + "/" + answer, null);
	}
}
