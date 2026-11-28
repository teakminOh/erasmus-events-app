package pt.labdsof.events.coreapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.sql.SQLException;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.RestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
class PostgresHealthApiTest {
	@MockitoBean
	HikariDataSource dataSource;
	@LocalServerPort
	int port;

	@Test
	void unavailableDatabaseTakesReadinessDownAndKeepsProcessLive() throws SQLException {
		when(dataSource.getConnection()).thenThrow(new SQLException("Unavailable"));
		RestClient client = RestClient.builder().baseUrl("http://localhost:" + port + "/actuator/health").build();
		assertThat(status(client, "")).isEqualTo(503);
		assertThat(status(client, "/readiness")).isEqualTo(503);
		assertThat(status(client, "/liveness")).isEqualTo(200);
	}

	private int status(RestClient client, String path) {
		return client.get().uri(path).exchange((request, response) -> response.getStatusCode().value());
	}
}
