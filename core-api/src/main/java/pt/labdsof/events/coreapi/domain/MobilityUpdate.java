package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import jakarta.validation.constraints.NotNull;

import pt.labdsof.events.coreapi.common.ApiException;

public record MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<@NotNull UUID> interests,
		String homeCountry, List<@NotNull String> languages, Boolean personalisationEnabled, Boolean discoverable) {

	private static final Set<String> COUNTRIES = Set.of(Locale.getISOCountries());
	private static final Set<String> LANGUAGES = Set.of(Locale.getISOLanguages());
	public static final int MAX_LANGUAGES = 6;

	public MobilityUpdate {
		interests = interests == null ? null : List.copyOf(interests);
		languages = languages == null ? null : List.copyOf(languages);
	}

	public MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests) {
		this(arrivalDate, departureDate, interests, null, null);
	}

	public MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<UUID> interests, String homeCountry,
			List<String> languages) {
		this(arrivalDate, departureDate, interests, homeCountry, languages, null, null);
	}

	/**
	 * Omitted fields keep their current value. An empty interests or languages list clears the choices, and an empty
	 * home country removes it.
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
				discoverable == null ? current.discoverable() : discoverable);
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
