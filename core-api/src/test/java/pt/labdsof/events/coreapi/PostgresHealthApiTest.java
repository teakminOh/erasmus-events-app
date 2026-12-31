package pt.labdsof.events.coreapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.sql.SQLException;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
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
	@Autowired
	JwtEncoder jwt;

	@Test
	void unavailableDatabaseTakesReadinessDownAndKeepsProcessLive() throws SQLException {
		when(dataSource.getConnection()).thenThrow(new SQLException("Unavailable"));
		RestClient client = RestClient.builder().baseUrl("http://localhost:" + port + "/actuator/health").build();
		assertThat(status(client, "")).isEqualTo(503);
		assertThat(status(client, "/readiness")).isEqualTo(503);
		assertThat(status(client, "/liveness")).isEqualTo(200);
	}

	/** Not a 401 or 403, which would tell a student that their login or role is wrong. */
	@Test
	void withoutADatabaseASignedInUserIsToldToTryAgain() throws SQLException {
		when(dataSource.getConnection()).thenThrow(new SQLException("Unavailable"));
		String token = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),
				JwtClaimsSet.builder().subject(UUID.randomUUID().toString()).claim("role", "STUDENT")
						.expiresAt(Instant.now().plusSeconds(60)).build())).getTokenValue();
		RestClient client = RestClient.builder().baseUrl("http://localhost:" + port + "/api/v1").build();
		String me = client.get().uri("/me").headers(h -> h.setBearerAuth(token)).exchange(
				(request, response) -> response.getStatusCode().value() + response.bodyTo(String.class));
		assertThat(me).startsWith("503").contains("SERVICE_BUSY");
		String login = client.post().uri("/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body(Map.of("email", "ana@isep.ipp.pt", "password", "synthetic-password"))
				.exchange((request, response) -> response.getStatusCode().value() + response.bodyTo(String.class));
		assertThat(login).startsWith("503").contains("SERVICE_BUSY");
	}

	private int status(RestClient client, String path) {
		return client.get().uri(path).exchange((request, response) -> response.getStatusCode().value());
	}
}
