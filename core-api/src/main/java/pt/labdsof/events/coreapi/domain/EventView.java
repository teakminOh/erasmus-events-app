package pt.labdsof.events.coreapi.domain;

/**
 * An event as the API shows it. {@code waitlistPosition} is the viewer's place on the waitlist (from 1), or null if
 * they aren't waiting (F21). {@code hostName} is the first name of the student or organiser who posted it.
 * {@code organisationName} is the association or programme the organiser represents, shown on their events (rule 4);
 * null if they publish as themselves.
 */
public record EventView(Event event, String categoryName, int goingCount, boolean subscribed, int waitlistCount,
		Integer waitlistPosition, String hostName, String organisationName) {

	/** Built by the stores; the service adds who posted it. */
	public EventView(Event event, String categoryName, int goingCount, boolean subscribed, int waitlistCount,
			Integer waitlistPosition) {
		this(event, categoryName, goingCount, subscribed, waitlistCount, waitlistPosition, null, null);
	}

	public EventView withHost(String hostName, String organisationName) {
		return new EventView(event, categoryName, goingCount, subscribed, waitlistCount, waitlistPosition, hostName,
				organisationName);
	}

}
