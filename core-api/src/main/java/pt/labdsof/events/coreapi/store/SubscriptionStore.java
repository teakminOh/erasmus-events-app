package pt.labdsof.events.coreapi.store;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.Friend;

/**
 * Who is going to an event (F6) and who waits for a place (F21). The service calls these while it holds the event's
 * row lock, so the going count can't change between a check and a write.
 */
public interface SubscriptionStore {

	/** Adds the subscription; returns false if the user was already subscribed. Must be atomic (rule 6). */
	boolean add(UUID eventId, UUID userId);

	/** Returns true if the user was going, so a place was freed. */
	boolean remove(UUID eventId, UUID userId);

	boolean exists(UUID eventId, UUID userId);

	int countByEvent(UUID eventId);

	/** Who is going (F22). */
	List<UUID> participants(UUID eventId);

	/**
	 * F9: the viewer's friends who are going, for each of these events that has any. Friends exist
	 * only in PostgreSQL.
	 */
	default Map<UUID, List<Friend>> friendsGoing(UUID viewer, Collection<UUID> events) {
		return Map.of();
	}

	/** Adds the user to the end of the waitlist; returns false if they were already on it. */
	boolean addToWaitlist(UUID eventId, UUID userId);

	boolean removeFromWaitlist(UUID eventId, UUID userId);

	int waitlistCount(UUID eventId);

	/** The user's place on the waitlist, starting at 1, or null if they are not on it. */
	Integer waitlistPosition(UUID eventId, UUID userId);

	/**
	 * Moves the first student on the waitlist to going and, in the same transaction, queues their "a place opened
	 * up" email. Returns who moved up, or empty if nobody was waiting.
	 */
	Optional<UUID> promoteNext(UUID eventId, String title);

}
