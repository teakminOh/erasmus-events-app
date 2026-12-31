package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import pt.labdsof.events.coreapi.common.ApiException;

public record MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<@NotNull UUID> interests,
		String homeCountry, List<@NotNull String> languages, Boolean personalisationEnabled, Boolean discoverable,
		String instagram, String whatsapp, List<@NotNull @Valid Prompt> prompts) {

	private static final Set<String> COUNTRIES = Set.of(Locale.getISOCountries());
	private static final Set<String> LANGUAGES = Set.of(Locale.getISOLanguages());
	public static final int MAX_LANGUAGES = 6;
	private static final Pattern INSTAGRAM = Pattern.compile("[A-Za-z0-9._]{1,30}");
	private static final Pattern INSTAGRAM_PREFIX = Pattern.compile(
			"^(https?://)?(www\\.)?instagram\\.com/|^@|[/?].*", Pattern.CASE_INSENSITIVE);
	private static final Pattern WHATSAPP = Pattern.compile("\\+[1-9][0-9]{6,14}");
	// "+44 (0)7700…": the 0 is only dialled inside the country, so it is dropped with its brackets.
	private static final Pattern WHATSAPP_FILLER = Pattern.compile("\\(0\\)|[\\s().-]");

	public MobilityUpdate {
		interests = interests == null ? null : List.copyOf(interests);
		languages = languages == null ? null : List.copyOf(languages);
		prompts = prompts == null ? null : List.copyOf(prompts);
	}

	public MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests) {
		this(arrivalDate, departureDate, interests, null, null);
	}

	public MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests, String homeCountry,
			List<String> languages) {
		this(arrivalDate, departureDate, interests, homeCountry, languages, null, null, null, null, null);
	}

	/**
	 * Omitted fields keep their current value. An empty interests, languages or prompts list clears the choices, and an
	 * empty home country, Instagram or WhatsApp removes it.
	 */
	public StudentProfile apply(StudentProfile current) {
		LocalDate arrival = arrivalDate == null ? current.arrivalDate() : arrivalDate;
		LocalDate departure = departureDate == null ? current.departureDate() : departureDate;
		if (arrivalDate != null || departureDate != null) {
			if (arrival == null || departure == null || !departure.isAfter(arrival)) {
				throw ApiException.invalid("INVALID_MOBILITY_DATES", "Departure date must be after arrival date.");
			}
			if (arrival.getYear() < 1 || departure.getYear() > 9999 || departure.isAfter(arrival.plusYears(1))) {
				throw ApiException.invalid("INVALID_MOBILITY_DATES", "Enter a stay of up to 12 months.");
			}
		}
		List<UUID> selected = interests == null ? current.interests() : interests.stream().distinct().sorted().toList();
		boolean personalised = personalisationEnabled == null ? current.personalisationEnabled()
				: personalisationEnabled;
		return new StudentProfile(current.id(), current.name(), current.schoolEmail(), current.role(),
				current.organisationName(), arrival, departure, selected, country(current), spoken(current), personalised,
				discoverable == null ? current.discoverable() : discoverable,
				contact(instagram, current.instagram(), INSTAGRAM_PREFIX, INSTAGRAM,
						"Enter only your Instagram name, for example ana.erasmus."),
				contact(whatsapp, current.whatsapp(), WHATSAPP_FILLER, WHATSAPP,
						"Enter your WhatsApp number with + and the country code, for example +351 912 345 678."),
				answers(current));
	}

	/** Rule 27. An empty answer leaves its prompt out. */
	private List<Prompt> answers(StudentProfile current) {
		if (prompts == null) {
			return current.prompts();
		}
		List<Prompt> answered = prompts.stream()
				.map(item -> new Prompt(item.prompt(), item.answer().strip().replaceAll("\\s+", " ")))
				.filter(item -> !item.answer().isEmpty()).toList();
		if (answered.size() > Prompt.MAX || answered.stream().map(Prompt::prompt).distinct().count() < answered.size()
				|| answered.stream().anyMatch(item -> item.answer().length() > Prompt.MAX_ANSWER)) {
			throw ApiException.invalid("INVALID_PROMPTS", "Answer up to " + Prompt.MAX + " different prompts, with up to "
					+ Prompt.MAX_ANSWER + " characters each.");
		}
		return answered;
	}

	/** Null keeps the current value and blank removes it. What people paste around the name or number is dropped. */
	private static String contact(String value, String current, Pattern drop, Pattern valid, String message) {
		if (value == null) {
			return current;
		}
		if (value.isBlank()) {
			return null;
		}
		// The length first, so a very long value is refused before the patterns read it.
		String cleaned = value.length() > 200 ? "" : drop.matcher(value.strip()).replaceAll("");
		if (!valid.matcher(cleaned).matches()) {
			throw ApiException.invalid("INVALID_CONTACT", message);
		}
		return cleaned;
	}

	private String country(StudentProfile current) {
		if (homeCountry == null) {
			return current.homeCountry();
		}
		String code = homeCountry.trim().toUpperCase(Locale.ROOT);
		if (code.isEmpty()) {
			return null;
		}
		if (!COUNTRIES.contains(code)) {
			throw ApiException.invalid("INVALID_PROFILE", "Choose your home country from the list.");
		}
		return code;
	}

	private List<String> spoken(StudentProfile current) {
		if (languages == null) {
			return current.languages();
		}
		List<String> codes = languages.stream().map(code -> code.trim().toLowerCase(Locale.ROOT)).distinct().sorted()
				.toList();
		if (codes.size() > MAX_LANGUAGES || !LANGUAGES.containsAll(codes)) {
			throw ApiException.invalid("INVALID_PROFILE", "Choose up to " + MAX_LANGUAGES + " languages from the list.");
		}
		return codes;
	}

	public static ApiException invalidInterest() {
		return ApiException.invalid("INVALID_INTERESTS", "Choose interests from the approved categories.");
	}
}
