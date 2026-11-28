package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.NotNull;

import pt.labdsof.events.coreapi.common.ApiException;

public record MobilityUpdate(LocalDate arrivalDate, LocalDate departureDate, List<@NotNull UUID> interests) {
	public MobilityUpdate {
		interests = interests == null ? null : List.copyOf(interests);
	}

	/** Omitted fields keep their current value. An empty interests list clears the choices. */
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
		return new StudentProfile(current.id(), current.name(), current.schoolEmail(), current.role(),
				current.organisationName(), arrival, departure, selected);
	}

	public static ApiException invalidInterest() {
		return ApiException.invalid("INVALID_INTERESTS", "Choose interests from the approved categories.");
	}
}
