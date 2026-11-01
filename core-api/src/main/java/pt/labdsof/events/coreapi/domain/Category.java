package pt.labdsof.events.coreapi.domain;

import java.util.UUID;

/** A suggested category is not visible in filters until a moderator approves it (rule 10). */
public record Category(UUID id, String name, boolean approved) {

	public Category approve() {
		return new Category(id, name, true);
	}

}
