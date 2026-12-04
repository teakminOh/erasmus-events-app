package pt.labdsof.events.coreapi.domain;

/**
 * An event as the API shows it. {@code hostName} is the first name of the student or organiser who posted it.
 * {@code organisationName} is the association or programme the organiser represents, shown on their events (rule 4);
 * null if they publish as themselves.
 */
public record EventView(Event event, String categoryName, int goingCount, boolean subscribed, String hostName,
		String organisationName) {

	/** Built by the stores; the service adds who posted it. */
	public EventView(Event event, String categoryName, int goingCount, boolean subscribed) {
		this(event, categoryName, goingCount, subscribed, null, null);
	}

	public EventView withHost(String hostName, String organisationName) {
		return new EventView(event, categoryName, goingCount, subscribed, hostName, organisationName);
	}

}
