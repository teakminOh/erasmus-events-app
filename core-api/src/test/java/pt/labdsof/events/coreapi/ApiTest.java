package pt.labdsof.events.coreapi;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.domain.AccountStatus;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.store.UserStore;

/**
 * Walking-skeleton test: the whole application on a random port, called over HTTP like the frontend would,
 * with the demo data. Each test gets fresh in-memory data.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMetrics
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ApiTest {

	private static final String STUDENT = "demo.student@uni-demo.pt";
	private static final String ORGANISER = "demo.organiser@uni-demo.pt";
	private static final String MODERATOR = "demo.moderator@uni-demo.pt";

	@LocalServerPort
	int port;

	RestClient http;

	@Autowired
	UserStore users;

	@BeforeEach
	void setUp() {
		http = RestClient.builder().baseUrl("http://localhost:" + port).build();
	}

	@Test
	void healthCheckIsUp() {
		Response res = call(HttpMethod.GET, "/actuator/health", null, null);

		assertThat(res.status()).isEqualTo(200);
		assertThat(res.body()).containsEntry("status", "UP");
	}

	@Test
	void requestIdsSurviveSecurityErrorsAndInvalidHeadersAreReplaced() {
		String id = java.util.UUID.randomUUID().toString();
		String echoed = http.get().uri("/api/v1/events").header("X-Request-Id", id)
				.exchange((req, res) -> res.getHeaders().getFirst("X-Request-Id"));
		assertThat(echoed).isEqualTo(id);
		String replaced = http.get().uri("/actuator/health").header("X-Request-Id", "not-an-id")
				.exchange((req, res) -> res.getHeaders().getFirst("X-Request-Id"));
		assertThat(java.util.UUID.fromString(replaced).toString()).isEqualTo(replaced);
	}

	@Test
	void onlyModeratorCanReadPrometheusMetrics() {
		String endpoint = "/actuator/prometheus";
		assertThat(call(HttpMethod.GET, endpoint, null, null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.GET, endpoint, null, token(STUDENT)).status()).isEqualTo(403);
		String metrics = http.get().uri(endpoint).headers(h -> h.setBearerAuth(token(MODERATOR))).retrieve().body(String.class);
		assertThat(metrics).contains("http_server_requests_seconds_count", "http_server_requests_seconds_bucket");
	}

	@Test
	void withoutAConfiguredSecretEveryInternalCallIsRefused() {
		String endpoint = "/internal/accounts/" + java.util.UUID.randomUUID() + "/expire";
		assertThat(call(HttpMethod.POST, endpoint, null, null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.POST, endpoint, null, token(MODERATOR)).status()).isEqualTo(401);
		for (String empty : List.of("Bearer ", "Bearer", "")) {
			assertThat(http.post().uri(endpoint).header("Authorization", empty)
					.<Integer>exchange((req, res) -> res.getStatusCode().value())).isEqualTo(401);
		}
	}

	@Test
	void loginReturnsATokenWithTheRole() {
		Response res = login(ORGANISER, DemoData.DEMO_PASSWORD);

		assertThat(res.status()).isEqualTo(200);
		assertThat(res.body()).containsEntry("role", "ORGANISER").containsKey("token");
	}

	@Test
	void loginWithAWrongPasswordIsRefused() {
		Response res = login(STUDENT, "wrong");

		assertThat(res.status()).isEqualTo(401);
		assertThat(res.body()).containsEntry("code", "INVALID_CREDENTIALS");
	}

	@Test
	void endpointsNeedALogin() {
		Response res = call(HttpMethod.GET, "/api/v1/events", null, null);

		assertThat(res.status()).isEqualTo(401);
		assertThat(res.body()).containsEntry("code", "UNAUTHORIZED");
	}

	@Test
	void searchesDescriptionsWithinMultipleCategoriesAndOtherFilters() {
		String student = token(STUDENT);
		String path = "/api/v1/events?category=" + DemoData.CULTURE + "&category=" + DemoData.SPORTS
				+ "&q=SUBTITLES&place=Union&maxPrice=0";
		assertThat(items(call(HttpMethod.GET, path, null, student))).extracting(row -> row.get("title"))
				.containsExactly("Portuguese Movie Night");
		assertThat(items(call(HttpMethod.GET, "/api/v1/events?q=unknown-event", null, student))).isEmpty();
	}

	@Test
	void meReturnsTheLoggedInUser() {
		Response res = call(HttpMethod.GET, "/api/v1/me", null, token(STUDENT));

		assertThat(res.body()).containsEntry("name", "Demo Student").containsEntry("role", "STUDENT");
	}

	@Test
	void mobilityDatesMustBeOrderedAndOnlyTheSignedInStudentChanges() {
		String student = token(STUDENT);
		Map<String, String> invalid = Map.of("arrivalDate", "2027-09-01", "departureDate", "2027-08-31");
		assertThat(call(HttpMethod.PATCH, "/api/v1/me", invalid, student).body())
				.containsEntry("code", "INVALID_MOBILITY_DATES");
		Map<String, String> valid = Map.of("arrivalDate", "2027-09-01", "departureDate", "2028-02-01");
		assertThat(call(HttpMethod.PATCH, "/api/v1/me", valid, null).status()).isEqualTo(401);
		assertThat(call(HttpMethod.PATCH, "/api/v1/me", valid, student).body()).containsAllEntriesOf(valid);
		assertThat(call(HttpMethod.GET, "/api/v1/me", null, student).body()).containsAllEntriesOf(valid);
	}

	@Test
	void personalisationIsOffUntilTheStudentTurnsItOnAndOtherChangesKeepIt() {
		String student = token(STUDENT);
		assertThat(call(HttpMethod.GET, "/api/v1/me", null, student).body()).containsEntry("personalisationEnabled", false);
		assertThat(call(HttpMethod.PATCH, "/api/v1/me", Map.of("personalisationEnabled", true), student).body())
				.containsEntry("personalisationEnabled", true);
		assertThat(call(HttpMethod.PATCH, "/api/v1/me", Map.of("homeCountry", "ES"), student).body())
				.containsEntry("personalisationEnabled", true);
		call(HttpMethod.PATCH, "/api/v1/me", Map.of("personalisationEnabled", false), student);
		assertThat(call(HttpMethod.GET, "/api/v1/me", null, student).body()).containsEntry("personalisationEnabled", false);
	}

	@Test
	void theFeedListsTheDemoEventsInDateOrder() {
		Response res = call(HttpMethod.GET, "/api/v1/events", null, token(STUDENT));

		assertThat(res.status()).isEqualTo(200);
		assertThat(items(res)).extracting(e -> e.get("title"))
			.containsExactly("Welcome Party", "Futsal Tournament", "Portuguese Movie Night");
	}

	@Test
	void theFeedFiltersByCategory() {
		Response res = call(HttpMethod.GET, "/api/v1/events?category=" + DemoData.SPORTS, null, token(STUDENT));

		assertThat(items(res)).extracting(e -> e.get("title")).containsExactly("Futsal Tournament");
	}

	@Test
	void organiserCreatesAnEventAndStudentsSubscribe() {
		String organiser = token(ORGANISER);
		String student = token(STUDENT);
		Instant start = Instant.now().plus(5, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);

		Response created = call(HttpMethod.POST, "/api/v1/events", Map.of(
				"title", "Karaoke Night",
				"startsAt", start.toString(),
				"endsAt", start.plus(3, ChronoUnit.HOURS).toString(),
				"place", Map.of("name", "Student Union Bar", "address", "Building A"),
				"categoryId", DemoData.PARTIES.toString(),
				"price", 2.5), organiser);
		assertThat(created.status()).isEqualTo(201);
		assertThat(created.body()).containsEntry("status", "PUBLISHED").containsEntry("goingCount", 0);
		String path = "/api/v1/events/" + created.body().get("id");

		Response subscribed = call(HttpMethod.PUT, path + "/subscription", null, student);
		assertThat(subscribed.status()).isEqualTo(200);
		assertThat(subscribed.body()).containsEntry("goingCount", 1).containsEntry("subscribed", true);

		Response again = call(HttpMethod.PUT, path + "/subscription", null, student);
		assertThat(again.status()).isEqualTo(409);
		assertThat(again.body()).containsEntry("code", "ALREADY_SUBSCRIBED");

		Response cancelled = call(HttpMethod.POST, path + "/cancel", null, organiser);
		assertThat(cancelled.body()).containsEntry("status", "CANCELLED");
	}

	@Test
	void aStudentPostsAPlanAndAModeratorCannotCreateEvents() {
		Map<String, Object> plan = Map.of(
				"title", "Algarve this weekend",
				"startsAt", Instant.now().plus(1, ChronoUnit.DAYS).toString(),
				"endsAt", Instant.now().plus(2, ChronoUnit.DAYS).toString(),
				"place", Map.of("name", "Lagos"),
				"categoryId", DemoData.PARTIES.toString(),
				"price", 0);
		String student = token(STUDENT);

		Response created = call(HttpMethod.POST, "/api/v1/events", plan, student);
		assertThat(created.status()).isEqualTo(201);
		assertThat(created.body()).containsEntry("kind", "PLAN").containsEntry("hostName", "Demo")
			.containsEntry("organisationName", null);
		// Cancelled again, so the demo feed stays the same for the other tests.
		call(HttpMethod.POST, "/api/v1/events/" + created.body().get("id") + "/cancel", null, student);

		Response moderator = call(HttpMethod.POST, "/api/v1/events", plan, token(MODERATOR));
		assertThat(moderator.status()).isEqualTo(403);
		assertThat(moderator.body()).containsEntry("code", "CANNOT_CREATE_EVENTS");
	}

	@Test
	void invalidInputGetsTheErrorShape() {
		Response res = call(HttpMethod.POST, "/api/v1/events", Map.of("title", ""), token(ORGANISER));

		assertThat(res.status()).isEqualTo(400);
		assertThat(res.body()).containsEntry("code", "INVALID_INPUT");
	}

	@Test
	void unknownEventIsNotFound() {
		Response res = call(HttpMethod.GET, "/api/v1/events/00000000-0000-0000-0000-000000000999", null,
				token(STUDENT));

		assertThat(res.status()).isEqualTo(404);
		assertThat(res.body()).containsEntry("code", "NOT_FOUND");
	}

	@Test
	void moderatorApprovesASuggestedCategory() {
		String path = "/api/v1/categories/" + DemoData.BOARD_GAMES + "/approve";

		assertThat(call(HttpMethod.POST, path, null, token(STUDENT)).status()).isEqualTo(403);
		Response approved = call(HttpMethod.POST, path, null, token(MODERATOR));

		assertThat(approved.status()).isEqualTo(200);
		assertThat(approved.body()).containsEntry("approved", true);
	}

	/** AC4: a suspension or a role change signs the user out on the next request, not when the token expires. */
	@Test
	void aSuspendedAccountOrANewRoleIsSignedOutOnTheNextRequest() {
		String student = token(STUDENT);
		String organiser = token(ORGANISER);
		assertThat(call(HttpMethod.GET, "/api/v1/events", null, student).status()).isEqualTo(200);

		User user = users.findById(DemoData.STUDENT_ID).orElseThrow();
		users.save(new User(user.id(), user.name(), user.schoolEmail(), user.passwordHash(), user.role(),
				user.organisationName(), AccountStatus.SUSPENDED, user.arrivalDate(), user.departureDate()));
		Response suspended = call(HttpMethod.GET, "/api/v1/events", null, student);
		assertThat(suspended.status()).isEqualTo(401);
		assertThat(suspended.body()).containsEntry("code", "ACCOUNT_NOT_ACTIVE");
		Response refused = login(STUDENT, DemoData.DEMO_PASSWORD);
		assertThat(refused.status()).isEqualTo(403);
		assertThat(refused.body()).containsEntry("code", "ACCOUNT_SUSPENDED");

		User host = users.findById(DemoData.ORGANISER_ID).orElseThrow();
		users.save(new User(host.id(), host.name(), host.schoolEmail(), host.passwordHash(), Role.STUDENT,
				null, host.status(), host.arrivalDate(), host.departureDate()));
		assertThat(call(HttpMethod.GET, "/api/v1/events", null, organiser).status()).isEqualTo(401);
		assertThat(call(HttpMethod.GET, "/api/v1/events", null, token(ORGANISER)).status()).isEqualTo(200);
	}

	/** NFR6. The right password is refused too, so guessing on doesn't help, and the answer is the same without an account. */
	@Test
	void tenWrongPasswordsLockTheAccountForAWhileInAnySpelling() {
		for (String email : List.of("nobody@uni-demo.pt", "demo.spare@uni-demo.pt")) {
			for (int i = 0; i < 10; i++) {
				assertThat(login(i % 2 == 0 ? email : email.toUpperCase(java.util.Locale.ROOT), "wrong").status()).isEqualTo(401);
			}
			Response refused = login(email, DemoData.DEMO_PASSWORD);
			assertThat(refused.status()).isEqualTo(429);
			assertThat(refused.body()).containsEntry("code", "TOO_MANY_ATTEMPTS");
		}
		assertThat(login(STUDENT, DemoData.DEMO_PASSWORD).status()).isEqualTo(200);
	}

	/** All at the same time, which must not get more of them through. */
	@Test
	void aHundredWrongPasswordsFromOneAddressAreRefusedForThatAddressOnly() {
		List<Integer> answers = java.util.stream.IntStream.range(0, 105).parallel()
				.mapToObj(i -> guess("192.0.2.1", i)).toList();
		assertThat(answers).filteredOn(status -> status == 401).hasSize(100);
		assertThat(answers).filteredOn(status -> status == 429).hasSize(5);
		assertThat(guess("192.0.2.2", 105)).isEqualTo(401);
	}

	private int guess(String address, int number) {
		return http.post().uri("/api/v1/auth/login").header("CF-Connecting-IP", address)
				.body(Map.of("email", "guess" + number + "@uni-demo.pt", "password", "wrong"))
				.<Integer>exchange((req, res) -> res.getStatusCode().value());
	}

	/** ADR-022. */
	@Test
	void aLoginLastsTwelveHoursOrThirtyDaysAndAModeratorsOneHour() {
		assertThat(hours(STUDENT, false)).isEqualTo(12);
		assertThat(hours(STUDENT, true)).isEqualTo(30 * 24);
		assertThat(hours(MODERATOR, true)).isEqualTo(1);
	}

	private long hours(String email, boolean remember) {
		Response res = call(HttpMethod.POST, "/api/v1/auth/login",
				Map.of("email", email, "password", DemoData.DEMO_PASSWORD, "remember", remember), null);
		java.time.Instant expires = java.time.Instant.parse((String) res.body().get("expiresAt"));
		return Math.round(java.time.Duration.between(java.time.Instant.now(), expires).toMinutes() / 60.0);
	}

	// ---------- helpers ----------

	record Response(int status, Map<String, Object> body) {
	}

	private String token(String email) {
		return (String) login(email, DemoData.DEMO_PASSWORD).body().get("token");
	}

	private Response login(String email, String password) {
		return call(HttpMethod.POST, "/api/v1/auth/login", Map.of("email", email, "password", password), null);
	}

	@SuppressWarnings("unchecked")
	private static List<Map<String, Object>> items(Response res) {
		return (List<Map<String, Object>>) res.body().get("items");
	}

	@SuppressWarnings("unchecked")
	private Response call(HttpMethod method, String path, Object body, String token) {
		RestClient.RequestBodySpec request = http.method(method).uri(path).headers(h -> {
			if (token != null) {
				h.setBearerAuth(token);
			}
		});
		if (body != null) {
			request.contentType(MediaType.APPLICATION_JSON).body(body);
		}
		return request.exchange((req, res) -> new Response(res.getStatusCode().value(), res.bodyTo(Map.class)));
	}

}
