package pt.labdsof.events.coreapi.domain;

/**
 * An event as the API shows it. {@code organisationName} is the association or programme the organiser represents,
 * shown on their events (rule 4); null if they publish as themselves.
 */
public record EventView(Event event, String categoryName, int goingCount, boolean subscribed, String organisationName) {

	/** Built by the stores; the service adds the organisation name. */
	public EventView(Event event, String categoryName, int goingCount, boolean subscribed) {
		this(event, categoryName, goingCount, subscribed, null);
	}

	public EventView withOrganisationName(String name) {
		return new EventView(event, categoryName, goingCount, subscribed, name);
	}

}
