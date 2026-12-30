package pt.labdsof.events.coreapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import pt.labdsof.events.coreapi.common.ApiException;

/** What is really sent to the email provider. The API tests replace the sender. */
class ResendEmailSenderTest {
	private final List<String> received = new ArrayList<>();
	private int answer = 200;
	private HttpServer provider;
	private ResendEmailSender sender;

	@BeforeEach
	void start() throws IOException {
		provider = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		provider.createContext("/emails", exchange -> {
			received.add(exchange.getRequestHeaders().getFirst("Authorization") + " "
					+ new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
			exchange.sendResponseHeaders(answer, -1);
			exchange.close();
		});
		provider.start();
		sender = sender("https://events.example");
	}

	@AfterEach
	void stop() {
		provider.stop(0);
	}

	@Test
	void sendsTheRightLinkForEachEmail() {
		sender.sendVerification("ana@isep.ipp.pt", "token-1");
		sender.sendPasswordReset("rui@isep.ipp.pt", "token-2");

		assertThat(received).hasSize(2);
		assertThat(received.get(0)).startsWith("Bearer test-key ").contains("\"to\":\"ana@isep.ipp.pt\"",
				"\"from\":\"events@example.org\"", "Verify your Erasmus Events email",
				"https://events.example/#verify-email=token-1\\n");
		assertThat(received.get(1)).contains("\"to\":\"rui@isep.ipp.pt\"", "Choose a new Erasmus Events password",
				"https://events.example/#reset-password=token-2\\n");
	}

	@Test
	void aRefusalByTheProviderAndMissingSettingsAreTheSameError() {
		answer = 403;
		assertThatThrownBy(() -> sender.sendPasswordReset("ana@isep.ipp.pt", "token")).isInstanceOf(ApiException.class)
				.hasMessageNotContaining("ana@isep.ipp.pt").extracting("code").isEqualTo("EMAIL_UNAVAILABLE");
		assertThatCode(sender::requireAvailable).doesNotThrowAnyException();
		assertThatThrownBy(() -> sender("").requireAvailable()).isInstanceOf(ApiException.class);
		assertThatThrownBy(() -> sender("http://events.example").requireAvailable()).isInstanceOf(ApiException.class);
	}

	private ResendEmailSender sender(String website) {
		return new ResendEmailSender("test-key", "events@example.org", website,
				"http://localhost:" + provider.getAddress().getPort());
	}
}
