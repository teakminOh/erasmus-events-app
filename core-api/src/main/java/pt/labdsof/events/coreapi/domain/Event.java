package pt.labdsof.events.coreapi.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** An event. Immutable: changes return a new instance, which the store saves. */
public record Event(UUID id, UUID organiserId, UUID categoryId, Place place, String title, String description,
		Instant startsAt, Instant endsAt, BigDecimal price, String ticketLink, EventStatus status) {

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
			Instant endsAt, BigDecimal price, String ticketLink) {
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				status);
	}

	public Event cancel() {
		return new Event(id, organiserId, categoryId, place, title, description, startsAt, endsAt, price, ticketLink,
				EventStatus.CANCELLED);
	}

}
