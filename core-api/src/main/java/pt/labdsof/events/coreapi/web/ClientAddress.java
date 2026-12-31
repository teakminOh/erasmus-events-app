package pt.labdsof.events.coreapi.web;

import jakarta.servlet.http.HttpServletRequest;

/** Where a request comes from, for the limits on sign-in and password reset (NFR6). */
final class ClientAddress {

	private ClientAddress() {
	}

	/**
	 * Render is behind Cloudflare, which writes the visitor's address in its own header and replaces one that a visitor
	 * sends. Behind another proxy the address isn't known: null, so that all visitors don't share one limit. The first
	 * entry of {@code X-Forwarded-For} is not used, because the visitor can write it.
	 */
	static String of(HttpServletRequest request) {
		String visitor = request.getHeader("CF-Connecting-IP");
		if (visitor != null) {
			return visitor;
		}
		return request.getHeader("X-Forwarded-For") == null ? request.getRemoteAddr() : null;
	}
}
