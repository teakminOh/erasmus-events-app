package pt.labdsof.events.coreapi.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import pt.labdsof.events.coreapi.common.ApiException;

/**
 * Counts attempts for each key in a fixed time window (NFR6). Kept in memory, because the Core API runs as one
 * container (ADR-018): a restart forgets the counts. An attempt is counted before it is made, so many at the same time
 * can't pass the limit.
 */
@Component
public class AttemptLimiter {
	private static final int CLEAN_UP_ABOVE = 10_000;

	private record Attempts(int count, Instant until) { }

	private final Map<String, Attempts> byKey = new ConcurrentHashMap<>();
	private final Clock clock;

	public AttemptLimiter(Clock clock) {
		this.clock = clock;
	}

	/** Counts one attempt, or throws {@code 429} if there were already {@code max} in the window. */
	public void take(String key, int max, Duration window) {
		Instant now = clock.instant();
		if (byKey.size() > CLEAN_UP_ABOVE) {
			byKey.values().removeIf(attempts -> !attempts.until().isAfter(now));
		}
		Attempts taken = byKey.compute(key, (k, old) -> old == null || !old.until().isAfter(now)
				? new Attempts(1, now.plus(window)) : new Attempts(Math.min(old.count(), max) + 1, old.until()));
		if (taken.count() > max) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS",
					"Too many attempts. Try again in " + inWords(Duration.between(now, taken.until())) + ".");
		}
	}

	private static String inWords(Duration left) {
		long minutes = left.plusSeconds(59).toMinutes();
		if (minutes > 120) {
			return (minutes + 59) / 60 + " hours";
		}
		return minutes == 1 ? "1 minute" : minutes + " minutes";
	}

	/** Takes back one attempt that turned out to be fine. */
	public void giveBack(String key) {
		byKey.computeIfPresent(key, (k, old) -> new Attempts(Math.max(0, old.count() - 1), old.until()));
	}

	public void clear(String key) {
		byKey.remove(key);
	}
}
