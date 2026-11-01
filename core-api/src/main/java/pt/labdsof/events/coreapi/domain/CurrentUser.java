package pt.labdsof.events.coreapi.domain;

import java.util.UUID;

/** The logged-in user, taken from the JWT on each request. */
public record CurrentUser(UUID id, Role role) {

	public boolean is(Role expected) {
		return role == expected;
	}

}
