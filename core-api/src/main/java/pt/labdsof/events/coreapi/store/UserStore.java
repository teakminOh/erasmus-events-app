package pt.labdsof.events.coreapi.store;

import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.User;

public interface UserStore {

	Optional<User> findById(UUID id);

	Optional<User> findByEmail(String schoolEmail);

	void save(User user);

}
