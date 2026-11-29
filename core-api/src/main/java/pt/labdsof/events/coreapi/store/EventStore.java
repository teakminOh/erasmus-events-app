package pt.labdsof.events.coreapi.store;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.Instant;

import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.FeedFilter;

public interface EventStore {

	Optional<Event> findById(UUID id);

	default Optional<Event> findForUpdate(UUID id) {
		return findById(id);
	}

	List<EventView> feed(UUID viewer, FeedFilter filter, Instant now, Event after, int limit);

	void setHidden(UUID viewer, UUID event, boolean hidden);

	void save(Event event);

}
