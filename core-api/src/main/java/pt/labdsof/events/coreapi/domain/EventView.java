package pt.labdsof.events.coreapi.domain;

public record EventView(Event event, String categoryName, int goingCount, boolean subscribed) {
}
