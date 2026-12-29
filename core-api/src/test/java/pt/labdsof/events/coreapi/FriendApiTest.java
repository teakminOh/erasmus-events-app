package pt.labdsof.events.coreapi;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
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

import static org.assertj.core.api.Assertions.assertThat;

/** F8 and F27 (rules 7 and 24): requests, friends, contact links and invites, against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class FriendApiTest {
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@LocalServerPort int port;

	private record Actor(UUID id, String token) { }

	private Actor student(String name, boolean discoverable) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		LocalDate today = LocalDate.now();
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status, university_id, arrival_date,
					departure_date) values (?, ?, ?, ?, 'STUDENT', 'ACTIVE',
					(select id from core.universities where email_domain = 'isep.ipp.pt'), ?, ?)
				""").params(id, name, email, encoder.encode("synthetic-password"), today, today.plusDays(60)).update();
		db.sql("insert into core.student_profiles (user_id, discoverable) values (?, ?)").params(id, discoverable).update();
		return new Actor(id, auth.login(email, "synthetic-password").token());
	}

	private UUID event(Actor organiser, String status) {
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
	private ResponseEntity<Map> call(Actor actor, HttpMethod method, String path, Object body) {
		RestClient.RequestBodySpec spec = RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1")
				.defaultStatusHandler(status -> true, (request, response) -> { }).build()
				.method(method).uri(path).headers(h -> h.setBearerAuth(actor.token()));
		return (body == null ? spec : spec.contentType(MediaType.APPLICATION_JSON).body(body)).retrieve().toEntity(Map.class);
	}

	private int status(Actor actor, HttpMethod method, String path, Object body) {
		return call(actor, method, path, body).getStatusCode().value();
	}

	private int hi(Actor from, Actor to, String message, UUID event) {
		Map<String, Object> body = new HashMap<>();
		body.put("userId", to.id());
		body.put("message", message);
		body.put("eventId", event);
		return status(from, HttpMethod.POST, "/friends/requests", body);
	}

	@SuppressWarnings("unchecked")
	private List<Map<String, Object>> list(Actor actor, String key) {
		return (List<Map<String, Object>>) call(actor, HttpMethod.GET, "/friends", null).getBody().get(key);
	}

	private int answer(Actor me, Actor from, String answer) {
		return status(me, HttpMethod.POST, "/friends/requests/" + from.id() + "/" + answer, null);
	}

	@SuppressWarnings("unchecked")
	private boolean listed(Actor viewer, Actor other) {
		return ((List<Map<String, Object>>) call(viewer, HttpMethod.GET, "/me/people", null).getBody().get("items")).stream()
				.anyMatch(person -> other.id().toString().equals(person.get("id")));
	}

	@Test
	void contactLinksAreSharedOnlyWhileFriends() {
		Actor ana = student("Ana Silva", true);
		Actor ben = student("Ben Jones", true);
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("instagram", "https://www.instagram.com/ana.erasmus/?hl=en",
				"whatsapp", "+351 912-345-678"))).isEqualTo(200);
		assertThat(call(ana, HttpMethod.GET, "/me", null).getBody()).containsEntry("instagram", "ana.erasmus")
				.containsEntry("whatsapp", "+351912345678");
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("whatsapp", "912345678"))).isEqualTo(400);
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("instagram", "javascript:alert(1)"))).isEqualTo(400);

		assertThat(hi(ana, ben, "  Coffee?  ", null)).isEqualTo(204);
		assertThat(hi(ana, ben, "Again", null)).isEqualTo(409);
		Map<String, Object> request = list(ben, "requests").get(0);
		assertThat(request).containsEntry("firstName", "Ana").containsEntry("message", "Coffee?")
				.doesNotContainKeys("instagram", "whatsapp");
		assertThat(list(ana, "sent")).hasSize(1);
		assertThat(listed(ana, ben)).isFalse();

		// Only the person who was asked can accept.
		assertThat(answer(ana, ben, "accept")).isEqualTo(404);
		assertThat(answer(ben, ana, "accept")).isEqualTo(204);
		assertThat(list(ben, "friends").get(0)).containsEntry("instagram", "ana.erasmus")
				.containsEntry("whatsapp", "+351912345678");
		assertThat(list(ana, "friends")).hasSize(1);
		// Friends stay friends when one of them leaves the list of people.
		call(ana, HttpMethod.PATCH, "/me", Map.of("discoverable", false));
		assertThat(list(ben, "friends")).hasSize(1);

		assertThat(status(ben, HttpMethod.DELETE, "/friends/" + ana.id(), null)).isEqualTo(204);
		assertThat(list(ben, "friends")).isEmpty();
		assertThat(list(ana, "friends")).isEmpty();
		assertThat(list(ana, "sent")).isEmpty();
		call(ana, HttpMethod.PATCH, "/me", Map.of("discoverable", true));
		assertThat(hi(ana, ben, "Please", null)).isEqualTo(409);
		assertThat(hi(ben, ana, "Sorry!", null)).isEqualTo(204);
	}

	@Test
	void aDeclinedRequestLooksSentAndCannotBeRepeated() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		hi(ana, ben, null, null);
		assertThat(answer(ben, ana, "decline")).isEqualTo(204);
		assertThat(list(ben, "requests")).isEmpty();
		assertThat(list(ana, "sent")).hasSize(1);
		assertThat(hi(ana, ben, "Hello?", null)).isEqualTo(409);
		assertThat(answer(ben, ana, "accept")).isEqualTo(404);
	}

	@Test
	void onlySomeoneYouCanSeeCanBeAskedAndAReportEndsContact() {
		Actor ana = student("Ana", true);
		Actor hidden = student("Hidden", false);
		assertThat(hi(ana, hidden, "Hi", null)).isEqualTo(404);
		assertThat(hi(hidden, ana, "Hi", null)).isEqualTo(404);
		assertThat(hi(ana, ana, "Hi", null)).isEqualTo(404);
		assertThat(hi(ana, new Actor(UUID.randomUUID(), ""), "Hi", null)).isEqualTo(404);

		Actor rude = student("Rude", true);
		hi(rude, ana, "Something rude", null);
		status(ana, HttpMethod.POST, "/reports", Map.of("userId", rude.id(), "reason", "OFFENSIVE"));
		assertThat(list(ana, "requests")).isEmpty();
		assertThat(listed(rude, ana)).isFalse();

		// Saying hi to someone who already said hi accepts them.
		Actor ben = student("Ben", true);
		hi(ben, ana, "Hi", null);
		assertThat(hi(ana, ben, "Hi too", null)).isEqualTo(204);
		assertThat(list(ana, "friends")).hasSize(1);
	}

	@Test
	void requestsAreLimitedPerDay() {
		Actor ana = student("Ana", true);
		for (int i = 0; i < 20; i++) {
			db.sql("insert into core.friendships (requester_id, addressee_id) values (?, ?)")
					.params(ana.id(), student("Someone", true).id()).update();
		}
		assertThat(hi(ana, student("One more", true), "Hi", null)).isEqualTo(429);
	}

	@Test
	void invitesAreForYourOwnEventsAndDisappearOnceAnswered() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID plan = event(ana, "PUBLISHED");
		UUID notMine = event(student("Host", false), "PUBLISHED");
		// A refused invite sends nothing at all.
		assertThat(hi(ana, ben, "Join me", notMine)).isEqualTo(400);
		assertThat(list(ben, "requests")).isEmpty();

		assertThat(hi(ana, ben, "Join me", plan)).isEqualTo(204);
		assertThat((Map<?, ?>) list(ben, "requests").get(0).get("event")).extracting("title").isEqualTo("Hike");
		assertThat(list(ben, "invites")).isEmpty();
		answer(ben, ana, "accept");
		assertThat(list(ben, "invites")).hasSize(1);

		assertThat(status(ben, HttpMethod.PUT, "/events/" + plan + "/subscription", null)).isEqualTo(200);
		assertThat(list(ben, "invites")).isEmpty();

		UUID second = event(ana, "PUBLISHED");
		assertThat(status(ana, HttpMethod.POST, "/friends/" + ben.id() + "/invites", Map.of("eventId", second))).isEqualTo(204);
		assertThat(status(ben, HttpMethod.DELETE, "/me/invites/" + ana.id() + "/" + second, null)).isEqualTo(204);
		status(ana, HttpMethod.POST, "/friends/" + ben.id() + "/invites", Map.of("eventId", second));
		assertThat(list(ben, "invites")).isEmpty();
		assertThat(status(student("Stranger", true), HttpMethod.POST, "/friends/" + ben.id() + "/invites",
				Map.of("eventId", second))).isEqualTo(404);
		assertThat(status(ana, HttpMethod.POST, "/friends/" + ben.id() + "/invites",
				Map.of("eventId", event(ana, "CANCELLED")))).isEqualTo(400);

		// Rule 18: deleting the account removes the friendship and the invites.
		assertThat(status(ana, HttpMethod.DELETE, "/me", null)).isEqualTo(204);
		assertThat(list(ben, "friends")).isEmpty();
		assertThat(db.sql("select count(*) from core.friendships where ? in (requester_id, addressee_id)").param(ana.id())
				.query(Integer.class).single()).isZero();
		assertThat(db.sql("select count(*) from core.event_invites where ? in (from_id, to_id)").param(ana.id())
				.query(Integer.class).single()).isZero();
	}
}
