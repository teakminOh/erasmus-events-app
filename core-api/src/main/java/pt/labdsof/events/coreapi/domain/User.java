package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.UUID;

public record User(UUID id, String name, String schoolEmail, String passwordHash, Role role,
		String organisationName, AccountStatus status, LocalDate arrivalDate, LocalDate departureDate) {

	public boolean isActive() {
		return status == AccountStatus.ACTIVE;
	}

}
