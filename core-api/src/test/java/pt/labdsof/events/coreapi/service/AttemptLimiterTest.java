package pt.labdsof.events.coreapi.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import pt.labdsof.events.coreapi.common.ApiException;

/** NFR6: sign-in and password reset can only be tried so often. */
class AttemptLimiterTest {
	private static final Duration WINDOW = Duration.ofMinutes(15);

	private Instant now = Instant.parse("2026-12-30T12:00:00Z");
	private final AttemptLimiter limiter = new AttemptLimiter(new Clock() {
		@Override
		public Instant instant() {
			return now;
		}

		@Override
		public ZoneOffset getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(java.time.ZoneId zone) {
			return this;
		}
	});

	@Test
	void refusesAfterTheLimitUntilTheWindowEnds() {
		limiter.take("ana", 2, WINDOW);
		limiter.take("ana", 2, WINDOW);
		now = now.plus(Duration.ofMinutes(5));
		assertThatThrownBy(() -> limiter.take("ana", 2, WINDOW)).isInstanceOf(ApiException.class)
				.hasMessage("Too many attempts. Try again in 10 minutes.");
		assertThatCode(() -> limiter.take("rui", 2, WINDOW)).doesNotThrowAnyException();
		now = now.plus(Duration.ofMinutes(10));
		assertThatCode(() -> limiter.take("ana", 2, WINDOW)).doesNotThrowAnyException();
	}

	@Test
	void aLongWaitIsGivenInHours() {
		limiter.take("ana", 1, Duration.ofDays(1));
		now = now.plus(Duration.ofMinutes(30));
		assertThatThrownBy(() -> limiter.take("ana", 1, Duration.ofDays(1)))
				.hasMessage("Too many attempts. Try again in 24 hours.");
	}

	@Test
	void anAttemptCanBeTakenBackAndAKeyForgotten() {
		limiter.take("ana", 1, WINDOW);
		limiter.giveBack("ana");
		assertThatCode(() -> limiter.take("ana", 1, WINDOW)).doesNotThrowAnyException();
		limiter.clear("ana");
		assertThatCode(() -> limiter.take("ana", 1, WINDOW)).doesNotThrowAnyException();
		assertThatThrownBy(() -> limiter.take("ana", 1, WINDOW)).isInstanceOf(ApiException.class);
	}
}
