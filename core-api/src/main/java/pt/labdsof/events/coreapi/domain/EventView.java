package pt.labdsof.events.coreapi.domain;

import java.util.List;

/**
 * An event as the API shows it. {@code waitlistPosition} is the viewer's place on the waitlist (from 1), or null if
 * they aren't waiting (F21). {@code hostName} is the first name of the student or organiser who posted it.
 * {@code organisationName} is the association or programme the organiser represents, shown on their events (rule 4);
 * null if they publish as themselves. {@code participants} are the first names of those going, and null when the
 * viewer may not see them: only the creator and students going can (F22).
 */
public record EventView(Event event, String categoryName, int goingCount, boolean subscribed, int waitlistCount,
		Integer waitlistPosition, String hostName, String organisationName, List<String> participants) {

	public EventView {
		participants = participants == null ? null : List.copyOf(participants);
	}

	/** Built by the stores; the service adds who posted it and, for one event, who is going. */
	public EventView(Event event, String categoryName, int goingCount, boolean subscribed, int waitlistCount,
			Integer waitlistPosition) {
		this(event, categoryName, goingCount, subscribed, waitlistCount, waitlistPosition, null, null, null);
	}

	public EventView withHost(String hostName, String organisationName) {
		return new EventView(event, categoryName, goingCount, subscribed, waitlistCount, waitlistPosition, hostName,
				organisationName, participants);
	}

	public EventView withParticipants(List<String> names) {
		return new EventView(event, categoryName, goingCount, subscribed, waitlistCount, waitlistPosition, hostName,
				organisationName, names);
	}

	/** The group chat link (F22), only for those who may see the participants. */
	public String visibleChatLink() {
		return participants == null ? null : event.chatLink();
	}

}
