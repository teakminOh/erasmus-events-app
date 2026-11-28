package pt.labdsof.events.coreapi.config;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

@Configuration
@Profile("postgres")
@EnableTransactionManagement
public class PostgresConfig {

	@Bean
	HikariDataSource dataSource(@Value("${DB_JDBC_URL}") String url,
			@Value("${DB_USERNAME}") String username, @Value("${DB_PASSWORD}") String password) {
		HikariConfig config = new HikariConfig();
		config.setJdbcUrl(url);
		config.setUsername(username);
		config.setPassword(password);
		config.setMaximumPoolSize(4);
		config.setConnectionTimeout(3000);
		return new HikariDataSource(config);
	}

	@Bean
	HealthIndicator postgresHealthIndicator(DataSource source) {
		return () -> {
			try (Connection connection = source.getConnection()) {
				return connection.isValid(2) ? Health.up().build() : Health.down().build();
			} catch (SQLException ex) {
				return Health.down().build();
			}
		};
	}

	@Bean
	JdbcClient jdbcClient(DataSource source) {
		return JdbcClient.create(source);
	}

	@Bean
	JdbcTransactionManager transactionManager(DataSource source) {
		return new JdbcTransactionManager(source);
	}
}
