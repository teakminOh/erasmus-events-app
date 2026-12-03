package pt.labdsof.events.coreapi.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * An event. Immutable: changes return a new instance, which the store saves. {@code changedAt} is when the time or
 * place last changed (null if never), the same changes that notify subscribers (F16). {@code kind} is fixed when the
 * event is created. {@code capacity} is how many students can go (F21), or null for no limit. {@code chatLink} is the
 * group chat invite that only the creator and those going see (F22).
 */
public record Event(UUID id, UUID organiserId, UUID categoryId, Place place, String title, String description,
		Instant startsAt, Instant endsAt, BigDecimal price, String ticketLink, EventStatus status, Instant changedAt,
		EventKind kind, Integer capacity, String chatLink) {

	/** A new official event, never changed. */
	public Event(UUID id, UUID organiserId, UUID categoryId, Place place, String title, String description,
			Instant startsAt, Instant endsAt, BigDecimal price, String ticketLink, EventStatus status) {
		this(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink, status, null,
				EventKind.OFFICIAL, null, null);
	}

	/** True when a student who joins now goes on the waitlist instead. */
	public boolean isFull(int going) {
		return capacity != null && going >= capacity;
	}

	public boolean hasEnded(Instant now) {
		return !endsAt.isAfter(now);
	}

	/** Shown in the feed and open for subscriptions: published and not ended (rules 6 and 11). */
	public boolean isActive(Instant now) {
		return status == EventStatus.PUBLISHED && !hasEnded(now);
	}

	public boolean isOrganisedBy(UUID userId) {
		return organiserId.equals(userId);
	}

	public Event withDetails(UUID categoryId, Place place, String title, String description, Instant startsAt,
			Instant endsAt, BigDecimal price, String ticketLink, Integer capacity, String chatLink, Instant now) {
		boolean timeOrPlaceChanged = !startsAt.equals(this.startsAt) || !endsAt.equals(this.endsAt)
				|| !Objects.equals(place, this.place);
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				status, timeOrPlaceChanged ? now : changedAt, kind, capacity, chatLink);
	}

	public Event cancel() {
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				EventStatus.CANCELLED, changedAt, kind, capacity, chatLink);
	}

}
