package pt.labdsof.events.coreapi.store;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.Event;

public interface EventStore {

	Optional<Event> findById(UUID id);

	default Optional<Event> findForUpdate(UUID id) {
		return findById(id);
	}

	List<Event> findAll();

	void save(Event event);

}
