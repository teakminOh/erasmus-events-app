package pt.labdsof.events.coreapi.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * {@code kind} shows only plans or only official events (F20); null shows both. {@code friendsGoing} shows only events a
 * friend of the viewer goes to, and plans a friend posted (F9). {@code mine} shows only events the viewer goes to, waits
 * for or posted (F30), also when they hid them from the feed or when they were cancelled.
 */
public record FeedFilter(List<UUID> categories, String query, String place, Instant from, Instant to,
		BigDecimal maxPrice, EventKind kind, boolean friendsGoing, boolean mine) {
	public static final FeedFilter NONE = new FeedFilter(List.of(), null, null, null, null, null);

	public FeedFilter(List<UUID> categories, String query, String place, Instant from, Instant to,
			BigDecimal maxPrice) {
		this(categories, query, place, from, to, maxPrice, null);
	}

	public FeedFilter(List<UUID> categories, String query, String place, Instant from, Instant to,
			BigDecimal maxPrice, EventKind kind) {
		this(categories, query, place, from, to, maxPrice, kind, false, false);
	}

	/** The same filter, limited to events that overlap {@code [start, end]} (F24, "only during my stay"). */
	public FeedFilter within(Instant start, Instant end) {
		Instant newFrom = from == null || from.isBefore(start) ? start : from;
		Instant newTo = to == null || to.isAfter(end) ? end : to;
		return new FeedFilter(categories, query, place, newFrom, newTo, maxPrice, kind, friendsGoing, mine);
	}

	public FeedFilter {
		categories = categories == null ? List.of() : List.copyOf(categories);
	}

	/** Without {@code friendsGoing} and {@code mine}: an event doesn't know the viewer. */
	public boolean matches(Event event) {
		return (categories.isEmpty() || categories.contains(event.categoryId()))
				&& (query == null || contains(event.title(), query) || contains(event.description(), query))
				&& (place == null || contains(event.place().name(), place))
				&& (from == null || !event.endsAt().isBefore(from))
				&& (to == null || !event.startsAt().isAfter(to))
				&& (maxPrice == null || event.price().compareTo(maxPrice) <= 0)
				&& (kind == null || event.kind() == kind);
	}

	private static boolean contains(String value, String term) {
		return value != null && value.toLowerCase(Locale.ROOT).contains(term.toLowerCase(Locale.ROOT));
	}
}
