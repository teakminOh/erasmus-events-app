package pt.labdsof.events.coreapi.service;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import pt.labdsof.events.coreapi.common.ApiException;

@Component
@Profile("postgres")
public class IdCardStorage {
	private final RestClient client;
	private final String origin;
	private final String key;

	public IdCardStorage(@Value("${SUPABASE_URL:}") String origin,
			@Value("${SUPABASE_SERVICE_ROLE_KEY:}") String key) {
		this.origin = origin.replaceFirst("/$", "");
		this.key = key;
		SimpleClientHttpRequestFactory transport = new SimpleClientHttpRequestFactory();
		transport.setConnectTimeout(3000);
		transport.setReadTimeout(5000);
		client = RestClient.builder().requestFactory(transport).build();
	}

	record Signed(String url, String signedURL) { }

	public String upload(UUID id) {
		return sign("/object/upload/sign/id-cards/" + id, Map.of(), true);
	}

	public String read(UUID id) {
		return sign("/object/sign/id-cards/" + id, Map.of("expiresIn", 120), false);
	}

	private String sign(String path, Map<String, Object> body, boolean upload) {
		try {
			Signed result = request(HttpMethod.POST, path).body(body).retrieve().body(Signed.class);
			String value = result == null ? null : (upload ? result.url() : result.signedURL());
			if (value == null || !value.startsWith(path + "?")) {
				throw unavailable();
			}
			return origin + "/storage/v1" + value;
		} catch (RestClientException ex) {
			throw unavailable();
		}
	}

	public void delete(UUID id) {
		try {
			request(HttpMethod.DELETE, "/object/id-cards").body(Map.of("prefixes", List.of(id.toString())))
					.retrieve().toBodilessEntity();
		} catch (RestClientException ex) {
			throw unavailable();
		}
	}

	private RestClient.RequestBodySpec request(HttpMethod method, String path) {
		if (key.isBlank() || !origin.matches("https://[a-zA-Z0-9.-]+")) {
			throw unavailable();
		}
		return client.method(method).uri(URI.create(origin + "/storage/v1" + path))
				.headers(h -> h.setBearerAuth(key)).header("apikey", key).contentType(MediaType.APPLICATION_JSON);
	}

	private static ApiException unavailable() {
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CARD_STORAGE_UNAVAILABLE",
				"ID-card storage is temporarily unavailable. Try again.");
	}
}
