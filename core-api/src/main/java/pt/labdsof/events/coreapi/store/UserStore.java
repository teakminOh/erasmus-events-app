package pt.labdsof.events.coreapi.store;

import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.StudentProfile;

public interface UserStore {

	Optional<User> findById(UUID id);

	Optional<User> findByEmail(String schoolEmail);

	void save(User user);

	StudentProfile profile(UUID id);

	StudentProfile updateProfile(UUID id, MobilityUpdate changes);

}
