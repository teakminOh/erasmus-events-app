package pt.labdsof.events.coreapi;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.service.AuthService;

import static org.assertj.core.api.Assertions.assertThat;

/** F7 (#47): reports, the moderator queue and the three decisions, against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class ReportApiTest {
	private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() { };
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@LocalServerPort int port;

	private record Actor(UUID id, String token) { }

	private Actor actor(String role) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		db.sql("insert into core.users(id,name,school_email,password_hash,role,status) values(?,?,?,?,?,'ACTIVE')")
				.param(id).param("Synthetic " + role).param(email).param(encoder.encode("synthetic-password"))
				.param(role).update();
		return new Actor(id, auth.login(email, "synthetic-password", false, null).token());
	}

	/** The CI database has the migrations but not the demo data, so each test makes what it needs. */
	private UUID category() {
		UUID id = UUID.randomUUID();
		db.sql("insert into core.categories (id, name, approved) values (?, ?, true)").param(id).param("Reports " + id)
				.update();
		return id;
	}

	private UUID event(Actor organiser) {
		UUID id = UUID.randomUUID();
		Instant start = Instant.now().plus(10, ChronoUnit.DAYS);
		db.sql("""
				insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status)
				values (?, ?, ?, 'Synthetic place', 'Reported fixture', ?, ?, 0, 'PUBLISHED')
				""").param(id).param(organiser.id()).param(category())
				.param(java.sql.Timestamp.from(start)).param(java.sql.Timestamp.from(start.plus(2, ChronoUnit.HOURS)))
				.update();
		return id;
	}

	private RestClient.RequestBodySpec call(Actor who, HttpMethod method, String path) {
		return RestClient.create("http://localhost:" + port + "/api/v1").method(method).uri(path)
				.headers(h -> h.setBearerAuth(who.token())).contentType(MediaType.APPLICATION_JSON);
	}

	private int status(RestClient.RequestHeadersSpec<?> request) {
		return request.exchange((req, res) -> res.getStatusCode().value());
	}

	private boolean active(UUID event) {
		return db.sql("select exists(select 1 from core.v_active_events where id = ?)").param(event)
				.query(Boolean.class).single();
	}

	private String reportStatus(UUID id) {
		return db.sql("select status from core.reports where id = ?").param(id).query(String.class).single();
	}

	@Test
	void aReportedEventLeavesRecommendationsUntilAModeratorDecides() {
		Actor host = actor("STUDENT");
		Actor ana = actor("STUDENT");
		Actor ben = actor("STUDENT");
		Actor moderator = actor("MODERATOR");
		UUID plan = event(host);
		assertThat(active(plan)).isTrue();

		// AC1: the report is OPEN and in the queue; reporting it twice, or your own plan, is refused.
		Map<?, ?> first = call(ana, HttpMethod.POST, "/reports").body(Map.of("eventId", plan, "reason", "FAKE"))
				.retrieve().body(Map.class);
		assertThat(first.get("status")).isEqualTo("OPEN");
		assertThat(status(call(ana, HttpMethod.POST, "/reports").body(Map.of("eventId", plan, "reason", "SPAM"))))
				.isEqualTo(409);
		assertThat(status(call(host, HttpMethod.POST, "/reports").body(Map.of("eventId", plan, "reason", "SPAM"))))
				.isEqualTo(400);
		assertThat(status(call(ana, HttpMethod.POST, "/reports")
				.body(Map.of("eventId", plan, "userId", host.id(), "reason", "SPAM")))).isEqualTo(400);
		assertThat(status(call(ana, HttpMethod.POST, "/reports").body(Map.of("eventId", plan, "reason", "BORING"))))
				.isEqualTo(400);
		assertThat(status(call(ben, HttpMethod.POST, "/reports")
				.body(Map.of("eventId", plan, "reason", "OFFENSIVE", "details", "Asks for money")))).isEqualTo(201);

		// AC3: an event with an open report is not recommended or given to the assistant.
		assertThat(active(plan)).isFalse();

		// Only real moderators see the queue; the reporter's identity is not in it.
		assertThat(status(call(ana, HttpMethod.GET, "/reports?status=OPEN"))).isEqualTo(403);
		List<Map<String, Object>> queue = call(moderator, HttpMethod.GET, "/reports?status=OPEN").retrieve().body(LIST);
		Map<String, Object> row = queue.stream().filter(r -> first.get("id").equals(r.get("id"))).findFirst().orElseThrow();
		assertThat(row).containsEntry("eventTitle", "Reported fixture").containsEntry("openReports", 2)
				.containsEntry("prompts", List.of())
				.doesNotContainKeys("reporterId");

		// Dismissing closes every open report on the plan, so it is recommended again.
		String decision = "/reports/" + first.get("id") + "/decision";
		assertThat(status(call(ana, HttpMethod.POST, decision).body(Map.of("decision", "DISMISS")))).isEqualTo(403);
		assertThat(status(call(moderator, HttpMethod.POST, decision).body(Map.of("decision", "SUSPEND_USER"))))
				.isEqualTo(400);
		assertThat(status(call(moderator, HttpMethod.POST, decision).body(Map.of("decision", "DISMISS")))).isEqualTo(204);
		assertThat(db.sql("select count(*) from core.reports where event_id = ? and status = 'OPEN'").param(plan)
				.query(Integer.class).single()).isZero();
		assertThat(db.sql("select reviewer_id from core.reports where id = ?").param(UUID.fromString((String) first.get("id")))
				.query(UUID.class).single()).isEqualTo(moderator.id());
		assertThat(active(plan)).isTrue();
		assertThat(status(call(moderator, HttpMethod.POST, decision).body(Map.of("decision", "DISMISS")))).isEqualTo(409);

		// AC2: a new report, and the moderator removes the plan. It is then gone for everyone.
		UUID again = UUID.fromString((String) call(ana, HttpMethod.POST, "/reports")
				.body(Map.of("eventId", plan, "reason", "FAKE")).retrieve().body(Map.class).get("id"));
		assertThat(status(call(moderator, HttpMethod.POST, "/reports/" + again + "/decision")
				.body(Map.of("decision", "REMOVE_EVENT")))).isEqualTo(204);
		assertThat(reportStatus(again)).isEqualTo("ACTIONED");
		assertThat(db.sql("select status from core.events where id = ?").param(plan).query(String.class).single())
				.isEqualTo("REMOVED");
		assertThat(status(call(ben, HttpMethod.GET, "/events/" + plan))).isEqualTo(404);
	}

	@Test
	void aSuspendedUserIsSignedOutOnTheNextRequest() {
		Actor spammer = actor("STUDENT");
		Actor ana = actor("STUDENT");
		Actor moderator = actor("MODERATOR");
		Actor other = actor("MODERATOR");
		assertThat(status(call(ana, HttpMethod.POST, "/reports").body(Map.of("userId", ana.id(), "reason", "OTHER"))))
				.isEqualTo(400);
		assertThat(status(call(ana, HttpMethod.POST, "/reports").body(Map.of("userId", UUID.randomUUID(), "reason", "OTHER"))))
				.isEqualTo(404);
		UUID report = UUID.fromString((String) call(ana, HttpMethod.POST, "/reports")
				.body(Map.of("userId", spammer.id(), "reason", "SPAM")).retrieve().body(Map.class).get("id"));
		assertThat(status(call(spammer, HttpMethod.GET, "/events"))).isEqualTo(200);

		String decision = "/reports/" + report + "/decision";
		assertThat(status(call(moderator, HttpMethod.POST, decision).body(Map.of("decision", "REMOVE_EVENT"))))
				.isEqualTo(400);
		assertThat(status(call(moderator, HttpMethod.POST, decision).body(Map.of("decision", "SUSPEND_USER"))))
				.isEqualTo(204);
		assertThat(reportStatus(report)).isEqualTo("ACTIONED");
		// AC4: the old token stops working at once, and logging in again is refused.
		assertThat(status(call(spammer, HttpMethod.GET, "/events"))).isEqualTo(401);
		assertThat(db.sql("select status from core.users where id = ?").param(spammer.id()).query(String.class).single())
				.isEqualTo("SUSPENDED");

		// A report about a moderator goes to another moderator, and moderators can't be suspended.
		UUID aboutModerator = UUID.fromString((String) call(ana, HttpMethod.POST, "/reports")
				.body(Map.of("userId", moderator.id(), "reason", "OTHER")).retrieve().body(Map.class).get("id"));
		String path = "/reports/" + aboutModerator + "/decision";
		assertThat(status(call(moderator, HttpMethod.POST, path).body(Map.of("decision", "DISMISS")))).isEqualTo(403);
		assertThat(status(call(other, HttpMethod.POST, path).body(Map.of("decision", "SUSPEND_USER")))).isEqualTo(409);
		assertThat(status(call(other, HttpMethod.POST, path).body(Map.of("decision", "DISMISS")))).isEqualTo(204);
	}

	@Test
	void thePublishedDemoModeratorCannotDecide() {
		// The demo data saves this account by id, so a row added here is simply overwritten by a later seed.
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status)
				values (?, 'Demo Moderator', 'demo.moderator@uni-demo.pt', ?, 'MODERATOR', 'ACTIVE') on conflict do nothing
				""").param(DemoData.MODERATOR_ID).param(encoder.encode(DemoData.DEMO_PASSWORD)).update();
		String token = auth.login("demo.moderator@uni-demo.pt", DemoData.DEMO_PASSWORD, false, null).token();
		Actor demo = new Actor(DemoData.MODERATOR_ID, token);
		assertThat(status(call(demo, HttpMethod.GET, "/reports?status=OPEN"))).isEqualTo(403);
	}
}
