package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Public fields of the signed-in user's profile. */
public record StudentProfile(UUID id, String name, String schoolEmail, Role role, String organisationName,
		LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests) {
	public StudentProfile {
		interests = List.copyOf(interests);
	}

	public static StudentProfile of(User user, List<UUID> interests) {
		return new StudentProfile(user.id(), user.name(), user.schoolEmail(), user.role(), user.organisationName(),
				user.arrivalDate(), user.departureDate(), interests);
	}
}
