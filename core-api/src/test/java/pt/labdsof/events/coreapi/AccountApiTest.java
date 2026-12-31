package pt.labdsof.events.coreapi;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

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

import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.service.AccountService;
import pt.labdsof.events.coreapi.service.AuthService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** #16: deleting an account (rule 18) and clearing history (rule 17), against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
		properties = "app.internal.secret=" + AccountApiTest.INTERNAL_SECRET)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class AccountApiTest {
	static final String INTERNAL_SECRET = "test-internal-secret-of-32-bytes-or-more";
	private static final String PASSWORD = "synthetic-password";
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@Autowired AccountService accounts;
	@LocalServerPort int port;

	private record Actor(UUID id, String email, String token) { }

	private Actor student(String password) {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		LocalDate today = LocalDate.now();
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status, arrival_date, departure_date)
				values (?, 'Synthetic student', ?, ?, 'STUDENT', 'ACTIVE', ?, ?)
				""").params(id, email, encoder.encode(password), today.minusDays(10), today.plusDays(60)).update();
		return new Actor(id, email, auth.login(email, password, false, null).token());
	}

	/** The CI database has the migrations but not the demo data, so the test makes its own category. */
	private UUID category() {
		UUID id = UUID.randomUUID();
		db.sql("insert into core.categories (id, name, approved) values (?, ?, true)").params(id, "Account " + id).update();
		return id;
	}

	private UUID event(Actor organiser, UUID category, int inDays, Integer capacity) {
		UUID id = UUID.randomUUID();
		Instant start = Instant.now().plus(inDays, ChronoUnit.DAYS);
		db.sql("""
				insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status,
					capacity) values (?, ?, ?, 'Synthetic place', 'Account fixture', ?, ?, 0, 'PUBLISHED', ?)
				""").params(id, organiser.id(), category, java.sql.Timestamp.from(start),
						java.sql.Timestamp.from(start.plus(2, ChronoUnit.HOURS)), capacity).update();
		return id;
	}

	private void going(Actor student, UUID event) {
		db.sql("insert into core.subscriptions (event_id, user_id) values (?, ?)").params(event, student.id()).update();
	}

	private int count(String table, Actor who) {
		return db.sql("select count(*) from " + table + " where user_id = ?").param(who.id()).query(Integer.class).single();
	}

	private boolean has(String table, UUID event, Actor who) {
		return db.sql("select exists (select from " + table + " where event_id = ? and user_id = ?)")
				.params(event, who.id()).query(Boolean.class).single();
	}

	private int status(Actor who, HttpMethod method, String path) {
		return RestClient.create("http://localhost:" + port + "/api/v1").method(method).uri(path)
				.headers(h -> h.setBearerAuth(who.token())).contentType(MediaType.APPLICATION_JSON)
				.exchange((req, res) -> res.getStatusCode().value());
	}

	@Test
	void clearingHistoryForgetsHiddenAndPastEventsButKeepsWhatIsToCome() {
		Actor me = student(PASSWORD);
		Actor host = student(PASSWORD);
		UUID category = category();
		UUID upcoming = event(host, category, 5, null);
		UUID hidden = event(host, category, 6, null);
		UUID past = event(host, category, -3, null); // ended: created in the past, so no change email is queued
		going(me, upcoming);
		going(me, past);
		db.sql("insert into core.hidden_events (user_id, event_id) values (?, ?)").params(me.id(), hidden).update();

		assertThat(status(me, HttpMethod.DELETE, "/me/history")).isEqualTo(204);
		assertThat(count("core.hidden_events", me)).isZero();
		assertThat(has("core.subscriptions", past, me)).isFalse();
		assertThat(has("core.subscriptions", upcoming, me)).isTrue();
	}

	@Test
	void deletingAnAccountAnonymisesItCancelsItsEventsAndGivesItsPlacesAway() {
		Actor me = student(PASSWORD);
		Actor host = student(PASSWORD);
		Actor ana = student(PASSWORD);
		Actor ben = student(PASSWORD);
		UUID category = category();
		db.sql("insert into core.student_interests (user_id, category_id) values (?, ?)").params(me.id(), category).update();
		db.sql("insert into core.student_profiles (user_id, home_country, languages) values (?, 'ES', '{es}')")
				.param(me.id()).update();
		UUID mine = event(me, category, 5, null);
		going(ana, mine);
		UUID full = event(host, category, 6, 1);
		going(me, full);
		db.sql("insert into core.waitlist (event_id, user_id) values (?, ?)").params(full, ben.id()).update();

		// A pending organiser request has an ID card image. Without the storage (as in CI) nothing is deleted.
		UUID request = UUID.randomUUID();
		db.sql("insert into core.verification_requests (id, user_id) values (?, ?)").params(request, me.id()).update();
		assertThat(status(me, HttpMethod.DELETE, "/me")).isEqualTo(503);
		assertThat(db.sql("select status from core.users where id = ?").param(me.id()).query(String.class).single())
				.isEqualTo("ACTIVE");
		db.sql("delete from core.verification_requests where id = ?").param(request).update();

		assertThat(status(me, HttpMethod.DELETE, "/me")).isEqualTo(204);
		Map<String, Object> row = db.sql("select * from core.users where id = ?").param(me.id()).query().singleRow();
		assertThat(row).containsEntry("status", "DELETED").containsEntry("name", "Deleted user")
				.containsEntry("arrival_date", null).containsEntry("departure_date", null);
		assertThat((String) row.get("school_email")).doesNotContain(me.email());
		assertThat(count("core.student_interests", me) + count("core.student_profiles", me) + count("core.subscriptions", me)
				+ count("core.waitlist", me)).isZero();
		assertThat(db.sql("select status from core.events where id = ?").param(mine).query(String.class).single())
				.isEqualTo("CANCELLED");
		// F21: the freed place goes to the first student on the waitlist.
		assertThat(has("core.subscriptions", full, ben)).isTrue();

		// The old token is refused at once, the password no longer works, and deleting again does nothing.
		assertThat(status(me, HttpMethod.GET, "/me")).isEqualTo(401);
		assertThatThrownBy(() -> auth.login(me.email(), PASSWORD, false, null)).isNotNull();
		accounts.delete(me.id());
		assertThat(db.sql("select name from core.users where id = ?").param(me.id()).query(String.class).single())
				.isEqualTo("Deleted user");

		// The cancellation and the waitlist move-up queued emails to Ana and Ben. The notification worker test later
		// drains every pending email in this shared database, so these must be skipped, not sent.
		db.sql("update core.users set status = 'SUSPENDED' where id in (?, ?)").params(ana.id(), ben.id()).update();
	}

	private int expire(String bearer, UUID account) {
		return RestClient.create("http://localhost:" + port).post().uri("/internal/accounts/{id}/expire", account)
				.headers(h -> {
					if (bearer != null) {
						h.setBearerAuth(bearer);
					}
				}).exchange((req, res) -> res.getStatusCode().value());
	}

	/** F18 (AC6). Deleting an account that is due is tested with the function's worker, which writes the reminder. */
	@Test
	void theInternalCallTakesOnlyItsOwnSecretAndNeverDeletesAnAccountThatIsNotDue() {
		Actor staying = student(PASSWORD);
		Actor left = student(PASSWORD);
		db.sql("update core.users set arrival_date = ?, departure_date = ? where id = ?")
				.params(LocalDate.now().minusDays(200), LocalDate.now().minusDays(100), left.id()).update();

		assertThat(expire(null, left.id())).isEqualTo(401);
		assertThat(expire("wrong", left.id())).isEqualTo(401);
		assertThat(expire(left.token(), left.id())).isEqualTo(401);
		// The secret opens nothing else.
		assertThat(status(new Actor(left.id(), left.email(), INTERNAL_SECRET), HttpMethod.GET, "/me")).isEqualTo(401);

		assertThat(expire(INTERNAL_SECRET, staying.id())).isEqualTo(409);
		assertThat(expire(INTERNAL_SECRET, left.id())).as("no reminder was sent yet").isEqualTo(409);
		assertThat(expire(INTERNAL_SECRET, UUID.randomUUID())).isEqualTo(404);
		assertThat(status(left, HttpMethod.GET, "/me")).isEqualTo(200);

		accounts.delete(left.id());
		assertThat(expire(INTERNAL_SECRET, left.id())).as("already deleted").isEqualTo(204);
	}

	@Test
	void theSharedDemoAccountsCannotBeDeleted() {
		Actor demo = student(DemoData.DEMO_PASSWORD);
		assertThat(status(demo, HttpMethod.DELETE, "/me")).isEqualTo(403);
		assertThat(status(demo, HttpMethod.GET, "/me")).isEqualTo(200);
	}
}
