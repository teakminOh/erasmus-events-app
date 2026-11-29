package pt.labdsof.events.coreapi.service;

import java.net.URI;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import pt.labdsof.events.coreapi.common.ApiException;

@Component
@Profile("postgres")
class ResendEmailSender implements EmailSender {
	private final RestClient client;
	private final String key;
	private final String from;
	private final String website;

	ResendEmailSender(@Value("${RESEND_API_KEY:}") String key, @Value("${VERIFICATION_EMAIL_FROM:}") String from,
			@Value("${STUDENT_WEB_ORIGIN:}") String website) {
		this.key = key;
		this.from = from;
		this.website = website;
		SimpleClientHttpRequestFactory transport = new SimpleClientHttpRequestFactory();
		transport.setConnectTimeout(3000);
		transport.setReadTimeout(5000);
		client = RestClient.builder().baseUrl("https://api.resend.com").requestFactory(transport).build();
	}

	@Override
	public void sendVerification(String recipient, String token) {
		if (key.isBlank() || from.isBlank() || website.isBlank()) {
			throw unavailable();
		}
		URI origin = URI.create(website);
		if (!"https".equals(origin.getScheme()) || origin.getHost() == null || origin.getUserInfo() != null
				|| origin.getQuery() != null || origin.getFragment() != null
				|| !(origin.getPath().isEmpty() || "/".equals(origin.getPath()))) {
			throw unavailable();
		}
		String link = origin.resolve("/#verify-email=" + token).toString();
		try {
			client.post().uri("/emails").headers(h -> h.setBearerAuth(key)).contentType(MediaType.APPLICATION_JSON)
					.body(Map.of("from", from, "to", recipient, "subject", "Verify your Erasmus Events email",
							"text", "Confirm the account you requested within 30 minutes:\n" + link
									+ "\nIf you did not request this account, ignore this message."))
					.retrieve().toBodilessEntity();
		} catch (RestClientException ex) {
			// Provider response bodies can contain a recipient address.
			throw unavailable();
		}
	}

	private static ApiException unavailable() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_UNAVAILABLE",
				"Verification email is temporarily unavailable. Please try again.");
	}
}
