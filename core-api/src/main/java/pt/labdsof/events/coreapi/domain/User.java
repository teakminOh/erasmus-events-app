package pt.labdsof.events.coreapi.domain;

import java.time.LocalDate;
import java.util.UUID;

/** {@code sessionVersion}: only tokens made with this version are accepted (ADR-022). Saving a user doesn't change it. */
public record User(UUID id, String name, String schoolEmail, String passwordHash, Role role,
		String organisationName, AccountStatus status, LocalDate arrivalDate, LocalDate departureDate, int sessionVersion) {

	public User(UUID id, String name, String schoolEmail, String passwordHash, Role role, String organisationName,
			AccountStatus status, LocalDate arrivalDate, LocalDate departureDate) {
		this(id, name, schoolEmail, passwordHash, role, organisationName, status, arrivalDate, departureDate, 0);
	}

	public boolean isActive() {
		return status == AccountStatus.ACTIVE;
	}

}
