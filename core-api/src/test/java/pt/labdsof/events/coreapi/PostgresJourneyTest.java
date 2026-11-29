package pt.labdsof.events.coreapi;

import java.nio.file.Path;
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
