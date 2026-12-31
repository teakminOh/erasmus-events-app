package pt.labdsof.events.coreapi;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.service.AuthService;
import pt.labdsof.events.coreapi.service.PeopleService;

import static org.assertj.core.api.Assertions.assertThat;

/** F26, rule 23: who sees whom, the order of the list, and profile photos, against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class PeopleApiTest {
	private static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3 };

	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@LocalServerPort int port;

	private UUID isep;
	private final LocalDate today = LocalDate.now();

	private record Actor(UUID id, String token) { }

	@BeforeEach
	void university() {
		isep = db.sql("select id from core.universities where email_domain = 'isep.ipp.pt'").query(UUID.class).single();
		// Each test starts with nobody listed.
		db.sql("update core.student_profiles set discoverable = false").update();
	}

	private Actor account(String name, String role, UUID university, LocalDate arrival) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status, university_id, arrival_date,
					departure_date) values (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)
				""").params(id, name, email, encoder.encode("synthetic-password"), role, university, arrival,
						today.plusDays(60)).update();
		return new Actor(id, auth.login(email, "synthetic-password", false, null).token());
	}

	private Actor listed(String name, LocalDate arrival, UUID... interests) {
		Actor actor = account(name, "STUDENT", isep, arrival);
		optIn(actor);
		for (UUID interest : interests) {
			db.sql("insert into core.student_interests (user_id, category_id) values (?, ?)").params(actor.id(), interest)
					.update();
		}
		return actor;
	}

	private void optIn(Actor actor) {
		Map<?, ?> profile = json(actor, HttpMethod.PATCH, "/me", Map.of("discoverable", true)).toEntity(Map.class).getBody();
		assertThat(profile.get("discoverable")).isEqualTo(true);
	}

	private UUID category(String name) {
		UUID id = UUID.randomUUID();
		db.sql("insert into core.categories (id, name, approved) values (?, ?, true)").params(id, name + " " + id).update();
		return id;
	}

	private RestClient.RequestBodySpec call(Actor actor, HttpMethod method, String path) {
		return RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1")
				.defaultStatusHandler(status -> true, (request, response) -> { }).build()
				.method(method).uri(path).headers(h -> h.setBearerAuth(actor.token()));
	}

	private RestClient.ResponseSpec json(Actor actor, HttpMethod method, String path, Object body) {
		return call(actor, method, path).contentType(MediaType.APPLICATION_JSON).body(body).retrieve();
	}

	private int upload(Actor actor, byte[] photo) {
		return call(actor, HttpMethod.PUT, "/me/photo").contentType(MediaType.IMAGE_JPEG).body(photo).retrieve()
				.toBodilessEntity().getStatusCode().value();
	}

	private int photoStatus(Actor viewer, Actor owner) {
		return call(viewer, HttpMethod.GET, "/people/" + owner.id() + "/photo").retrieve().toEntity(byte[].class)
				.getStatusCode().value();
	}

	@SuppressWarnings("unchecked")
	private List<Map<String, Object>> people(Actor actor) {
		return (List<Map<String, Object>>) call(actor, HttpMethod.GET, "/me/people").retrieve().body(Map.class).get("items");
	}

	private List<Object> names(Actor actor) {
		return people(actor).stream().map(person -> person.get("firstName")).toList();
	}

	@Test
	void theBestMatchesComeFirstAndOnlyWhatIsSharedIsShown() {
		UUID trips = category("Trips");
		UUID food = category("Food");
		UUID chess = category("Chess");
		Actor me = listed("Me Myself", today, trips, food);
		listed("Sameday Smith", today);
		listed("One Common", today.minusDays(5), food, chess);
		listed("Two Common", today.plusDays(7), trips, food);
		json(me, HttpMethod.PATCH, "/me", Map.of("languages", List.of("en"))).toBodilessEntity();
		Actor speaker = listed("Speaker Jones", today.minusDays(6));
		json(speaker, HttpMethod.PATCH, "/me", Map.of("languages", List.of("en"), "homeCountry", "ES")).toBodilessEntity();

		List<Map<String, Object>> items = people(me);
		assertThat(names(me)).containsExactly("Two", "One", "Speaker", "Sameday");
		assertThat(items.get(0)).containsEntry("greatMatch", true).containsEntry("arrival", "SAME_WEEK");
		assertThat((List<?>) items.get(0).get("sharedInterests")).hasSize(2);
		assertThat(items.get(1)).containsEntry("greatMatch", false);
		assertThat((List<?>) items.get(1).get("sharedInterests")).hasSize(1).noneMatch(n -> n.toString().startsWith("Chess"));
		assertThat(items.get(2)).containsEntry("homeCountry", "ES").containsEntry("languages", List.of("en"));
		assertThat(items.get(3)).containsEntry("arrival", "SAME_DAY").containsEntry("hasPhoto", false);
		// Nothing else leaves the API: no surname, email or dates.
		assertThat(items.get(0)).containsOnlyKeys("id", "firstName", "homeCountry", "languages", "hasPhoto", "arrival",
				"sharedInterests", "greatMatch", "prompts");
	}

	@Test
	void theListWidensToAMonthOnlyWhenFewPeopleArrivedThatWeek() {
		Actor me = listed("Me", today);
		listed("Month", today.minusDays(20));
		listed("Far", today.minusDays(31));
		assertThat(names(me)).containsExactly("Month");
		for (int i = 0; i < 6; i++) {
			listed("Week", today.minusDays(i));
		}
		assertThat(names(me)).hasSize(6).containsOnly("Week");
	}

	@Test
	void onlyActiveStudentsOfTheSameUniversityWhoBothOptedInSeeEachOther() {
		Actor me = account("Me", "STUDENT", isep, today);
		Actor ana = listed("Ana", today);
		assertThat(upload(ana, JPEG)).isEqualTo(204);
		assertThat(people(me)).isEmpty();
		assertThat(people(ana)).isEmpty();
		assertThat(photoStatus(me, ana)).isEqualTo(404);

		optIn(me);
		// A demo account has no university and a public password: it must never see a real student, or be seen.
		Actor demo = account("Demo", "STUDENT", null, today);
		optIn(demo);
		Actor otherDemo = account("Other", "STUDENT", null, today);
		optIn(otherDemo);
		Actor left = listed("Left", today);
		db.sql("update core.users set departure_date = ? where id = ?").params(today.minusDays(1), left.id()).update();
		Actor suspended = listed("Suspended", today);
		db.sql("update core.users set status = 'SUSPENDED' where id = ?").param(suspended.id()).update();

		assertThat(names(me)).containsExactly("Ana");
		assertThat(photoStatus(me, ana)).isEqualTo(200);
		assertThat(names(demo)).containsExactly("Other");
		assertThat(photoStatus(demo, ana)).isEqualTo(404);

		// F7: someone I report disappears for me.
		assertThat(json(me, HttpMethod.POST, "/reports", Map.of("userId", ana.id(), "reason", "OTHER")).toBodilessEntity()
				.getStatusCode().value()).isEqualTo(201);
		assertThat(people(me)).isEmpty();
		assertThat(photoStatus(me, ana)).isEqualTo(404);
		// A moderator can check the photo of a reported person, and only of a reported person.
		Actor moderator = account("Mod", "MODERATOR", null, null);
		assertThat(photoStatus(moderator, ana)).isEqualTo(200);
		assertThat(photoStatus(moderator, me)).isEqualTo(404);
	}

	@Test
	void aPhotoIsASmallJpegAndGoesWithTheAccount() {
		Actor me = listed("Me", today);
		Actor ana = listed("Ana", today);
		assertThat(upload(me, "<svg onload=alert(1)>".getBytes(java.nio.charset.StandardCharsets.UTF_8))).isEqualTo(400);
		byte[] large = new byte[PeopleService.MAX_PHOTO_BYTES + 1];
		System.arraycopy(JPEG, 0, large, 0, JPEG.length);
		assertThat(upload(me, large)).isEqualTo(413);
		assertThat(upload(account("Mod", "MODERATOR", null, null), JPEG)).isEqualTo(403);

		assertThat(upload(me, JPEG)).isEqualTo(204);
		// Saving the profile keeps the photo.
		json(me, HttpMethod.PATCH, "/me", Map.of("homeCountry", "PT")).toBodilessEntity();
		assertThat(call(ana, HttpMethod.GET, "/people/" + me.id() + "/photo").retrieve().body(byte[].class)).isEqualTo(JPEG);
		assertThat(people(ana).get(0)).containsEntry("hasPhoto", true);

		call(me, HttpMethod.DELETE, "/me/photo").retrieve().toBodilessEntity();
		assertThat(photoStatus(me, me)).isEqualTo(404);

		upload(me, JPEG);
		call(me, HttpMethod.DELETE, "/me").retrieve().toBodilessEntity();
		assertThat(people(ana)).isEmpty();
		assertThat(db.sql("select count(*) from core.student_profiles where user_id = ?").param(me.id())
				.query(Integer.class).single()).isZero();
	}
}
