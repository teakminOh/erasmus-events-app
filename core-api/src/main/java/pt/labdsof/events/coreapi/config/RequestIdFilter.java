package pt.labdsof.events.coreapi.config;

import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestIdFilter extends OncePerRequestFilter {
	private static final String HEADER = "X-Request-Id";
	private static final Pattern ID = Pattern.compile("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
	private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String supplied = request.getHeader(HEADER);
		// Echo a parsed UUID, never the raw header, so nothing else can be written into the response headers.
		String id = (supplied != null && ID.matcher(supplied).matches() ? UUID.fromString(supplied) : UUID.randomUUID())
				.toString();
		long start = System.nanoTime();
		response.setHeader(HEADER, id);
		try (MDC.MDCCloseable ignored = MDC.putCloseable("requestId", id)) {
			chain.doFilter(request, response);
			Object route = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
			log.atInfo().addKeyValue("method", request.getMethod()).addKeyValue("route", route == null ? "unmatched" : route)
					.addKeyValue("status", response.getStatus())
					.addKeyValue("durationMs", TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start))
					.log("HTTP request");
		}
	}
}
