package pt.labdsof.events.coreapi.store;

import java.util.UUID;

public interface SubscriptionStore {

	/** Adds the subscription; returns false if the user was already subscribed. Must be atomic (rule 6). */
	boolean add(UUID eventId, UUID userId);

	void remove(UUID eventId, UUID userId);

	boolean exists(UUID eventId, UUID userId);

	int countByEvent(UUID eventId);

}
