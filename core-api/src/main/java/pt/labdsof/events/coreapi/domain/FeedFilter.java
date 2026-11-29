package pt.labdsof.events.coreapi.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public record FeedFilter(List<UUID> categories, String query, String place, Instant from, Instant to,
		BigDecimal maxPrice) {
	public static final FeedFilter NONE = new FeedFilter(List.of(), null, null, null, null, null);

	public FeedFilter {
		categories = categories == null ? List.of() : List.copyOf(categories);
	}

	public boolean matches(Event event) {
		return (categories.isEmpty() || categories.contains(event.categoryId()))
				&& (query == null || contains(event.title(), query) || contains(event.description(), query))
				&& (place == null || contains(event.place().name(), place))
				&& (from == null || !event.endsAt().isBefore(from))
				&& (to == null || !event.startsAt().isAfter(to))
				&& (maxPrice == null || event.price().compareTo(maxPrice) <= 0);
	}

	private static boolean contains(String value, String term) {
		return value != null && value.toLowerCase(Locale.ROOT).contains(term.toLowerCase(Locale.ROOT));
	}
}
