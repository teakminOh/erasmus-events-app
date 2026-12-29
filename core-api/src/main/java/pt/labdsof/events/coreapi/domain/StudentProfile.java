package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Public fields of the signed-in user's profile. {@code homeCountry} (ISO 3166 code) and {@code languages} (ISO 639
 * codes) are optional (F23). {@code personalisationEnabled} lets "For you" use the student's subscriptions
 * (business rule 15), and {@code discoverable} lists them among the people who arrived around the same time (rule
 * 23); both are off until the student turns them on.
 */
public record StudentProfile(UUID id, String name, String schoolEmail, Role role, String organisationName,
		LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests, String homeCountry, List<String> languages,
		boolean personalisationEnabled, boolean discoverable) {
	public StudentProfile {
		interests = List.copyOf(interests);
		languages = languages == null ? List.of() : List.copyOf(languages);
	}

	public static StudentProfile of(User user, List<UUID> interests, String homeCountry, List<String> languages,
			boolean personalisationEnabled, boolean discoverable) {
		return new StudentProfile(user.id(), user.name(), user.schoolEmail(), user.role(), user.organisationName(),
				user.arrivalDate(), user.departureDate(), interests, homeCountry, languages, personalisationEnabled,
				discoverable);
	}
}
