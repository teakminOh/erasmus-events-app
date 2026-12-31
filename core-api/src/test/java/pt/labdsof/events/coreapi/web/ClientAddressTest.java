package pt.labdsof.events.coreapi.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class ClientAddressTest {

	@Test
	void isTheVisitorsOwnAddressOrUnknownButNeverTheProxys() {
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setRemoteAddr("10.0.0.1");
		assertThat(ClientAddress.of(request)).isEqualTo("10.0.0.1");
		request.addHeader("X-Forwarded-For", "192.0.2.7, 10.0.0.1");
		assertThat(ClientAddress.of(request)).isNull();
		request.addHeader("CF-Connecting-IP", "192.0.2.1");
		assertThat(ClientAddress.of(request)).isEqualTo("192.0.2.1");
	}
}
