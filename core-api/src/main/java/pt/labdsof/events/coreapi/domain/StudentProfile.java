package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Public fields of the signed-in user's profile. {@code homeCountry} (ISO 3166 code) and {@code languages} (ISO 639
 * codes) are optional (F23). {@code personalisationEnabled} lets "For you" use the student's subscriptions
 * (business rule 15), and {@code discoverable} lists them among the people who arrived around the same time (rule
 * 23); both are off until the student turns them on. {@code instagram}
 * (a name) and {@code whatsapp} (a number with +) are optional and shown only to accepted friends (rule 24).
 * {@code prompts} are up to two short answers for the people who see the student (rule 27).
 */
public record StudentProfile(UUID id, String name, String schoolEmail, Role role, String organisationName,
		LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests, String homeCountry, List<String> languages,
		boolean personalisationEnabled, boolean discoverable, String instagram, String whatsapp,
		List<Prompt> prompts) {
	public StudentProfile {
		interests = List.copyOf(interests);
		languages = languages == null ? List.of() : List.copyOf(languages);
		prompts = List.copyOf(prompts);
	}

	public static StudentProfile of(User user, List<UUID> interests, String homeCountry, List<String> languages,
			boolean personalisationEnabled, boolean discoverable, String instagram, String whatsapp,
			List<Prompt> prompts) {
		return new StudentProfile(user.id(), user.name(), user.schoolEmail(), user.role(), user.organisationName(),
				user.arrivalDate(), user.departureDate(), interests, homeCountry, languages, personalisationEnabled,
				discoverable, instagram, whatsapp, prompts);
	}
}
