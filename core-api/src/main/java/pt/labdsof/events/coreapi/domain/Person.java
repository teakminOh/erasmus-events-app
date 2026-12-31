package pt.labdsof.events.coreapi.domain;

import java.util.List;
import java.util.UUID;

/**
 * Another student in the "around the same time as you" list (F26, rule 23). {@code arrival} is only a range, never
 * the date, and {@code sharedInterests} never includes an interest the viewer doesn't have too.
 */
public record Person(UUID id, String firstName, String homeCountry, List<String> languages, boolean hasPhoto,
		Arrival arrival, List<String> sharedInterests, boolean greatMatch, List<Prompt> prompts) {

	/** Two interests in common make a "Great match". */
	public static final int GREAT_MATCH = 2;

	public enum Arrival { SAME_DAY, SAME_WEEK, SAME_MONTH }

	public Person {
		languages = List.copyOf(languages);
		sharedInterests = List.copyOf(sharedInterests);
		prompts = List.copyOf(prompts);
	}

	public static Person of(UUID id, String name, String homeCountry, List<String> languages, boolean hasPhoto,
			int daysApart, List<String> sharedInterests, List<Prompt> prompts) {
		Arrival arrival = daysApart == 0 ? Arrival.SAME_DAY : daysApart <= 7 ? Arrival.SAME_WEEK : Arrival.SAME_MONTH;
		return new Person(id, firstName(name), homeCountry, languages, hasPhoto, arrival, sharedInterests,
				sharedInterests.size() >= GREAT_MATCH, prompts);
	}

	/** Other students only ever see the first name. */
	public static String firstName(String name) {
		return name.strip().split("\\s+")[0];
	}
}
