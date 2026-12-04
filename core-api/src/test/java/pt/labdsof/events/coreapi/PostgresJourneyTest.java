package pt.labdsof.events.coreapi;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.images.builder.Transferable;
import org.testcontainers.utility.MountableFile;

import pt.labdsof.events.coreapi.config.DemoData;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles({"postgres", "demo"})
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
@Testcontainers
class PostgresJourneyTest {
	@Container
	static final GenericContainer<?> DATABASE = new GenericContainer<>("postgres:17")
			.withEnv("POSTGRES_PASSWORD", "container-only").withExposedPorts(5432)
			.withCopyFileToContainer(MountableFile.forHostPath(Path.of("../supabase/migrations").toAbsolutePath()),
					"/docker-entrypoint-initdb.d/")
			.withCopyToContainer(Transferable.of("create user journey password 'journey-test' in role core_api;"),
					"/docker-entrypoint-initdb.d/zz-login.sql")
			.waitingFor(Wait.forLogMessage(".*database system is ready to accept connections.*\\n", 2));

	@DynamicPropertySource
	static void database(DynamicPropertyRegistry properties) {
		properties.add("DB_JDBC_URL", () -> "jdbc:postgresql://" + DATABASE.getHost() + ":" + DATABASE.getMappedPort(5432) + "/postgres");
		properties.add("DB_USERNAME", () -> "journey");
		properties.add("DB_PASSWORD", () -> "journey-test");
	}

	@LocalServerPort int port;
	@Autowired JdbcClient db;

	record Token(String token) { }
	record Event(UUID id, int goingCount, boolean subscribed) { }
	record Feed(List<Event> items) { }

	@Test
	void concurrentJoinsCreateOneSubscriptionAndLeavingRestoresCount() {
		RestClient http = RestClient.create("http://localhost:" + port + "/api/v1");
		Token auth = http.post().uri("/auth/login").body(Map.of("email", "demo.student@uni-demo.pt",
				"password", DemoData.DEMO_PASSWORD)).retrieve().body(Token.class);
		RestClient student = http.mutate().defaultHeaders(h -> h.setBearerAuth(auth.token())).build();
		Event event = student.get().uri("/events").retrieve().body(Feed.class).items().get(0);
		String path = "/events/" + event.id() + "/subscription";
		CountDownLatch start = new CountDownLatch(1);
		var first = CompletableFuture.supplyAsync(() -> join(student, path, start));
		var second = CompletableFuture.supplyAsync(() -> join(student, path, start));
		start.countDown();
		assertThat(List.of(first.join(), second.join())).containsExactlyInAnyOrder(200, 409);
		assertThat(db.sql("select count(*) from core.subscriptions where user_id=? and event_id=?")
				.param(DemoData.STUDENT_ID).param(event.id()).query(Integer.class).single()).isEqualTo(1);
		Event joined = student.get().uri("/events/" + event.id()).retrieve().body(Event.class);
		assertThat(joined.goingCount()).isEqualTo(event.goingCount() + 1);
		assertThat(joined.subscribed()).isTrue();
		Event left = student.delete().uri(path).retrieve().body(Event.class);
		assertThat(left.goingCount()).isEqualTo(event.goingCount());
		assertThat(left.subscribed()).isFalse();
	}

	record Place(UUID id, String myStatus, int goingCount, int waitlistCount) { }

	/** F21: two students race for the last place; the one who leaves hands it to the other, who gets an email. */
	@Test
	void theLastPlaceGoesToOneStudentAndAFreedPlaceToTheWaitlist() throws SQLException {
		RestClient http = RestClient.create("http://localhost:" + port + "/api/v1");
		RestClient organiser = signedIn(http, "demo.organiser@uni-demo.pt");
		RestClient ana = signedIn(http, "demo.student@uni-demo.pt");
		RestClient ben = signedIn(http, "acceptance.student@uni-demo.pt");
		Place created = organiser.post().uri("/events").body(Map.of("title", "Douro boat trip",
				"startsAt", Instant.now().plus(60, ChronoUnit.DAYS).toString(),
				"endsAt", Instant.now().plus(60, ChronoUnit.DAYS).plus(4, ChronoUnit.HOURS).toString(),
				"place", Map.of("name", "Cais da Ribeira"), "categoryId", DemoData.CULTURE.toString(),
				"price", 0, "capacity", 1)).retrieve().body(Place.class);
		String path = "/events/" + created.id() + "/subscription";

		CountDownLatch start = new CountDownLatch(1);
		var first = CompletableFuture.supplyAsync(() -> take(ana, path, start));
		var second = CompletableFuture.supplyAsync(() -> take(ben, path, start));
		start.countDown();
		List<Place> results = List.of(first.join(), second.join());
		assertThat(results).extracting(Place::myStatus).containsExactlyInAnyOrder("GOING", "WAITLISTED");

		RestClient going = results.get(0).myStatus().equals("GOING") ? ana : ben;
		RestClient waiting = going == ana ? ben : ana;
		UUID waitingId = going == ana ? UUID.fromString("00000000-0000-0000-0000-000000000104") : DemoData.STUDENT_ID;
		going.delete().uri(path).retrieve().toBodilessEntity();

		Place promoted = waiting.get().uri("/events/" + created.id()).retrieve().body(Place.class);
		assertThat(promoted.myStatus()).isEqualTo("GOING");
		assertThat(promoted.goingCount()).isEqualTo(1);
		assertThat(promoted.waitlistCount()).isZero();
		// The notifier role sees the queued email (row-level security allows WAITLIST_PROMOTED).
		try (Connection admin = DriverManager.getConnection("jdbc:postgresql://" + DATABASE.getHost() + ":"
				+ DATABASE.getMappedPort(5432) + "/postgres", "postgres", "container-only");
				Statement sql = admin.createStatement()) {
			sql.execute("set role notify_subscribers");
			try (PreparedStatement query = admin.prepareStatement("select recipient_id from core.outbox"
					+ " where type = 'WAITLIST_PROMOTED' and payload->>'eventId' = ?")) {
				query.setString(1, created.id().toString());
				try (ResultSet rows = query.executeQuery()) {
					assertThat(rows.next()).isTrue();
					assertThat(rows.getObject(1, UUID.class)).isEqualTo(waitingId);
					assertThat(rows.next()).isFalse();
				}
			}
		}
	}

	record Profile(String homeCountry, List<String> languages) { }

	/** F23: the home country and languages are stored and read back, and cleared with an empty value. */
	@Test
	void aStudentSavesTheirHomeCountryAndLanguages() {
		RestClient student = signedIn(RestClient.create("http://localhost:" + port + "/api/v1"),
				"acceptance.student@uni-demo.pt");
		student.patch().uri("/me").body(Map.of("homeCountry", "es", "languages", List.of("es", "EN")))
				.retrieve().toBodilessEntity();
		assertThat(student.get().uri("/me").retrieve().body(Profile.class))
			.isEqualTo(new Profile("ES", List.of("en", "es")));

		student.patch().uri("/me").body(Map.of("homeCountry", "", "languages", List.of())).retrieve().toBodilessEntity();
		assertThat(student.get().uri("/me").retrieve().body(Profile.class)).isEqualTo(new Profile(null, List.of()));
	}

	private static RestClient signedIn(RestClient http, String email) {
		Token auth = http.post().uri("/auth/login").body(Map.of("email", email, "password", DemoData.DEMO_PASSWORD))
				.retrieve().body(Token.class);
		return http.mutate().defaultHeaders(h -> h.setBearerAuth(auth.token())).build();
	}

	private static Place take(RestClient student, String path, CountDownLatch start) {
		try {
			start.await();
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(ex);
		}
		return student.put().uri(path).retrieve().body(Place.class);
	}

	private int join(RestClient student, String path, CountDownLatch start) {
		try {
			start.await();
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(ex);
		}
		return student.put().uri(path).exchange((req, res) -> res.getStatusCode().value());
	}
}
