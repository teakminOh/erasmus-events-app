package pt.labdsof.events.coreapi.domain;

import java.util.UUID;

/** A friend who is going to an event (F9). {@code hasPhoto}: {@code GET /people/{id}/photo} has one. */
public record Friend(UUID id, String firstName, boolean hasPhoto) {
}
