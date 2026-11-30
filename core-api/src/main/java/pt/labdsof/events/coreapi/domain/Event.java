package pt.labdsof.events.coreapi.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * An event. Immutable: changes return a new instance, which the store saves. {@code changedAt} is when the time or
 * place last changed (null if never), the same changes that notify subscribers (F16).
 */
public record Event(UUID id, UUID organiserId, UUID categoryId, Place place, String title, String description,
		Instant startsAt, Instant endsAt, BigDecimal price, String ticketLink, EventStatus status, Instant changedAt) {

	/** A new event, never changed. */
	public Event(UUID id, UUID organiserId, UUID categoryId, Place place, String title, String description,
			Instant startsAt, Instant endsAt, BigDecimal price, String ticketLink, EventStatus status) {
		this(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink, status, null);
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
			Instant endsAt, BigDecimal price, String ticketLink, Instant now) {
		boolean timeOrPlaceChanged = !startsAt.equals(this.startsAt) || !endsAt.equals(this.endsAt)
				|| !Objects.equals(place, this.place);
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				status, timeOrPlaceChanged ? now : changedAt);
	}

	public Event cancel() {
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				EventStatus.CANCELLED, changedAt);
	}

}
