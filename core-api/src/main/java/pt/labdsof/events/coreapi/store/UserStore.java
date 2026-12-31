package pt.labdsof.events.coreapi.store;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.Participant;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.domain.StudentProfile;

public interface UserStore {

	Optional<User> findById(UUID id);

	/** Those of these users that exist, by id. One query for a whole page (NFR1). */
	default Map<UUID, User> findByIds(Collection<UUID> ids) {
		return ids.stream().distinct().flatMap(id -> findById(id).stream()).collect(Collectors.toMap(User::id, user -> user));
	}

	/** What the people going to the same event see of each other (F22), in no order. One query for all of them (NFR1). */
	default List<Participant> participants(Collection<UUID> ids) {
		return findByIds(ids).values().stream()
				.map(user -> new Participant(Person.firstName(user.name()), profile(user.id()).homeCountry())).toList();
	}

	Optional<User> findByEmail(String schoolEmail);

	void save(User user);

	StudentProfile profile(UUID id);

	StudentProfile updateProfile(UUID id, MobilityUpdate changes);

}
