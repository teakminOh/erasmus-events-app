package pt.labdsof.events.coreapi.service;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventKind;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.Participant;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.domain.FeedFilter;
import pt.labdsof.events.coreapi.domain.Friend;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.Place;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.store.CategoryStore;
import pt.labdsof.events.coreapi.store.EventStore;
import pt.labdsof.events.coreapi.store.SubscriptionStore;
import pt.labdsof.events.coreapi.store.UserStore;

/**
 * Events and subscriptions: feed (F4), filters (F5), create/edit/cancel (F3), subscribe (F6) and the going count
 * (F17). Rule numbers refer to "Main business rules" in 07-technical-design.md.
 */
@Service
public class EventService {

	/** Largest feed page, the same limit as the API's {@code limit} parameter. */
	public static final int MAX_PAGE_SIZE = 100;

	private final EventStore events;
	private final CategoryStore categories;
	private final SubscriptionStore subscriptions;
	private final UserStore users;
	private final AttemptLimiter limiter;
	private final Clock clock;

	public EventService(EventStore events, CategoryStore categories, SubscriptionStore subscriptions, UserStore users,
			AttemptLimiter limiter, Clock clock) {
		this.events = events;
		this.categories = categories;
		this.subscriptions = subscriptions;
		this.users = users;
		this.limiter = limiter;
		this.clock = clock;
	}

	/**
	 * What the organiser sends to create or edit an event. {@code capacity} 0 means no limit; on an edit, null keeps
	 * the current limit.
	 */
	public record EventDetails(String title, String description, Instant startsAt, Instant endsAt, Place place,
			UUID categoryId, BigDecimal price, String ticketLink, Integer capacity, String chatLink) {

		public EventDetails(String title, String description, Instant startsAt, Instant endsAt, Place place,
				UUID categoryId, BigDecimal price, String ticketLink) {
			this(title, description, startsAt, endsAt, place, categoryId, price, ticketLink, null, null);
		}

		public EventDetails(String title, String description, Instant startsAt, Instant endsAt, Place place,
				UUID categoryId, BigDecimal price, String ticketLink, Integer capacity) {
			this(title, description, startsAt, endsAt, place, categoryId, price, ticketLink, capacity, null);
		}

	}

	/** Largest number of places an event can have (F21). */
	public static final int MAX_CAPACITY = 50;

	/** So nobody can fill the feed, or use up the emails of the day by moving an event again and again (T13). */
	private static final Duration DAY = Duration.ofDays(1);
	static final int PLANS_PER_DAY = 20;
	static final int OFFICIAL_EVENTS_PER_DAY = 100;
	static final int MOVES_PER_DAY = 10;

	public record Page(List<EventView> items, UUID nextCursor) {
		public Page {
			items = List.copyOf(items);
		}
	}

	// ---------- feed ----------

	/** Chronological feed of active events (F4), with filters (F5) and cursor pagination. */
	/** Dates in the pilot city, for "only during my stay" (F24). */
	private static final ZoneId PILOT_ZONE = ZoneId.of("Europe/Lisbon");

	/**
	 * F24: limits the feed to events that overlap the student's stay, from the start of the arrival day to the end of
	 * the departure day. Without stay dates (organisers, moderators) the filter is unchanged.
	 */
	public Page feed(CurrentUser user, FeedFilter filter, boolean duringMyStay, UUID cursor, int limit) {
		if (duringMyStay) {
			var profile = users.profile(user.id());
			LocalDate arrival = profile.arrivalDate();
			LocalDate departure = profile.departureDate();
			if (arrival != null && departure != null) {
				filter = filter.within(arrival.atStartOfDay(PILOT_ZONE).toInstant(),
						departure.plusDays(1).atStartOfDay(PILOT_ZONE).toInstant().minusMillis(1));
			}
		}
		return feed(user, filter, cursor, limit);
	}

	public Page feed(CurrentUser user, FeedFilter filter, UUID cursor, int limit) {
		// The controller already allows only 1..100; checked here too, as every caller relies on it.
		if (limit < 1 || limit > MAX_PAGE_SIZE) {
			throw ApiException.invalid("INVALID_INPUT", "The page size must be between 1 and " + MAX_PAGE_SIZE);
		}
		Event after = cursor == null ? null : events.findById(cursor)
				.orElseThrow(() -> ApiException.invalid("INVALID_CURSOR", "Unknown cursor"));
		// Ask for one extra row to know whether there is a next page.
		List<EventView> rows = events.feed(user.id(), filter, clock.instant(), after, limit + 1);
		boolean more = rows.size() > limit;
		List<EventView> shown = more ? rows.subList(0, limit) : rows;
		// One lookup for all the organisers on the page, and one for all the friends going (F9).
		Map<UUID, User> hosts = users.findByIds(shown.stream().map(row -> row.event().organiserId()).toList());
		Map<UUID, List<Friend>> friends = subscriptions.friendsGoing(user.id(),
				shown.stream().map(row -> row.event().id()).toList());
		List<EventView> page = shown.stream()
			.map(row -> withHost(row, Optional.ofNullable(hosts.get(row.event().organiserId())))
				.withFriendsGoing(friends.getOrDefault(row.event().id(), List.of())))
			.toList();
		return new Page(page, more ? page.get(page.size() - 1).event().id() : null);
	}

	public EventView get(CurrentUser user, UUID eventId) {
		return view(visibleEvent(eventId), user);
	}

	// ---------- organiser actions ----------

	/**
	 * Verified organisers publish official events and students post plans (rule 2, F20); moderators publish nothing.
	 * Every event follows rule 5.
	 */
	public EventView create(CurrentUser user, EventDetails details) {
		if (!user.is(Role.ORGANISER) && !user.is(Role.STUDENT)) {
			throw ApiException.forbidden("CANNOT_CREATE_EVENTS", "Only students and verified organisers can create events");
		}
		validate(details);
		if (!details.startsAt().isAfter(clock.instant())) {
			throw ApiException.invalid("INVALID_EVENT", "The event must start in the future");
		}
		limiter.take("events:" + user.id(), user.is(Role.STUDENT) ? PLANS_PER_DAY : OFFICIAL_EVENTS_PER_DAY, DAY);
		Event event = new Event(UUID.randomUUID(), user.id(), details.categoryId(), details.place(),
				details.title().trim(), description(details), details.startsAt(), details.endsAt(), details.price(),
				details.ticketLink(), EventStatus.PUBLISHED, null, user.is(Role.ORGANISER) ? EventKind.OFFICIAL : EventKind.PLAN,
				limit(details.capacity()), blankToNull(details.chatLink()));
		events.save(event);
		return view(event, user);
	}

	/** Partial update: fields left null keep their current value. */
	@Transactional
	public EventView update(CurrentUser user, UUID eventId, EventDetails changes) {
		Event event = ownEditableEvent(user, eventId);
		EventDetails details = new EventDetails(
				changes.title() != null ? changes.title() : event.title(),
				changes.description() != null ? changes.description() : event.description(),
				changes.startsAt() != null ? changes.startsAt() : event.startsAt(),
				changes.endsAt() != null ? changes.endsAt() : event.endsAt(),
				changes.place() != null ? changes.place() : event.place(),
				changes.categoryId() != null ? changes.categoryId() : event.categoryId(),
				changes.price() != null ? changes.price() : event.price(),
				changes.ticketLink() != null ? changes.ticketLink() : event.ticketLink(),
				changes.capacity() != null ? changes.capacity() : event.capacity(),
				changes.chatLink() != null ? changes.chatLink() : event.chatLink());
		validate(details);
		Integer capacity = limit(details.capacity());
		if (capacity != null && capacity < subscriptions.countByEvent(eventId)) {
			throw ApiException.conflict("CAPACITY_BELOW_GOING",
					"More students are already going than the new number of places");
		}
		// Everyone going is emailed about a new time or place.
		if (!details.startsAt().equals(event.startsAt()) || !details.endsAt().equals(event.endsAt())
				|| !details.place().equals(event.place())) {
			limiter.take("moves:" + eventId, MOVES_PER_DAY, DAY);
		}
		Event updated = event.withDetails(details.categoryId(), details.place(), details.title().trim(),
				description(details), details.startsAt(), details.endsAt(), details.price(), details.ticketLink(),
				capacity, blankToNull(details.chatLink()), clock.instant());
		events.save(updated);
		fillFreePlaces(updated);
		return view(updated, user);
	}

	@Transactional
	public EventView cancel(CurrentUser user, UUID eventId) {
		Event cancelled = ownEditableEvent(user, eventId).cancel();
		events.save(cancelled);
		return view(cancelled, user);
	}

	// ---------- subscriptions ----------

	/**
	 * A user can subscribe only once, and only while the event is published and has not ended (rule 6). When every
	 * place is taken they join the waitlist instead (F21). The event row stays locked until the transaction ends, so
	 * two students can't both take the last place.
	 */
	@Transactional
	public EventView subscribe(CurrentUser user, UUID eventId) {
		Event event = lockVisibleEvent(eventId);
		if (!event.isActive(clock.instant())) {
			throw ApiException.conflict("EVENT_NOT_OPEN", "You can only subscribe to published events that have not ended");
		}
		if (subscriptions.exists(eventId, user.id()) || subscriptions.waitlistPosition(eventId, user.id()) != null) {
			throw ApiException.conflict("ALREADY_SUBSCRIBED", "You are already going or on the waitlist");
		}
		if (event.isFull(subscriptions.countByEvent(eventId))) {
			subscriptions.addToWaitlist(eventId, user.id());
		} else {
			subscriptions.add(eventId, user.id());
		}
		return view(event, user);
	}

	/**
	 * Leaves the event or its waitlist; doing it twice does nothing. A freed place goes to the first student on the
	 * waitlist, who is emailed (F21).
	 */
	@Transactional
	public EventView unsubscribe(CurrentUser user, UUID eventId) {
		Event event = lockVisibleEvent(eventId);
		if (subscriptions.remove(eventId, user.id())) {
			fillFreePlaces(event);
		} else {
			subscriptions.removeFromWaitlist(eventId, user.id());
		}
		return view(event, user);
	}

	/** Moves waiting students up while there are free places. The caller holds the event's row lock. */
	private void fillFreePlaces(Event event) {
		if (!event.isActive(clock.instant())) {
			return;
		}
		while (!event.isFull(subscriptions.countByEvent(event.id()))
				&& subscriptions.promoteNext(event.id(), event.title()).isPresent()) {
			// Each round moves one student up.
		}
	}

	/** An empty chat link removes it. */
	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	/** 0 means no limit. */
	private static Integer limit(Integer capacity) {
		return capacity == null || capacity == 0 ? null : capacity;
	}

	// ---------- helpers ----------

	@Transactional
	public void setHidden(CurrentUser user, UUID eventId, boolean hidden) {
		visibleEvent(eventId);
		events.setHidden(user.id(), eventId, hidden);
	}

	/** Removed events are hidden from everyone; cancelled ones stay visible so subscribers can see the change. */
	private Event visibleEvent(UUID eventId) {
		return events.findById(eventId)
			.filter(e -> e.status() != EventStatus.REMOVED)
			.orElseThrow(() -> ApiException.notFound("Event"));
	}

	private Event lockVisibleEvent(UUID eventId) {
		return events.findForUpdate(eventId).filter(event -> event.status() != EventStatus.REMOVED)
			.orElseThrow(() -> ApiException.notFound("Event"));
	}

	private Event ownEditableEvent(CurrentUser user, UUID eventId) {
		Event event = lockVisibleEvent(eventId);
		if (!event.isOrganisedBy(user.id())) {
			throw ApiException.forbidden("NOT_EVENT_ORGANISER", "Only the organiser of this event can change it");
		}
		if (event.status() != EventStatus.PUBLISHED || event.hasEnded(clock.instant())) {
			throw ApiException.conflict("EVENT_NOT_EDITABLE", "Cancelled or ended events can't be changed");
		}
		return event;
	}

	/** Rule 5: title, dates, place, an approved category and a price in euros that isn't negative. */
	private void validate(EventDetails d) {
		if (d.title() == null || d.title().isBlank()) {
			throw ApiException.invalid("INVALID_EVENT", "The title is required");
		}
		if (d.startsAt() == null || d.endsAt() == null || !d.endsAt().isAfter(d.startsAt())) {
			throw ApiException.invalid("INVALID_EVENT", "The end must be after the start");
		}
		if (d.place() == null || d.place().name() == null || d.place().name().isBlank()) {
			throw ApiException.invalid("INVALID_EVENT", "The place is required");
		}
		if (d.price() == null || d.price().signum() < 0) {
			throw ApiException.invalid("INVALID_EVENT", "The price can't be negative (0 means free)");
		}
		if (d.categoryId() == null || categories.findById(d.categoryId()).filter(Category::approved).isEmpty()) {
			throw ApiException.invalid("INVALID_EVENT", "The category must be an approved category");
		}
		if (d.capacity() != null && (d.capacity() < 0 || d.capacity() > MAX_CAPACITY)) {
			throw ApiException.invalid("INVALID_EVENT", "The number of places must be between 1 and " + MAX_CAPACITY
					+ ", or 0 for no limit");
		}
		if (d.chatLink() != null && !d.chatLink().isBlank() && !isChatInvite(d.chatLink().trim())) {
			throw ApiException.invalid("INVALID_CHAT_LINK",
					"The group chat link must be a WhatsApp (https://chat.whatsapp.com/…) or Telegram (https://t.me/…) invite");
		}
		if (d.ticketLink() != null && !isHttpsUrl(d.ticketLink())) {
			throw ApiException.invalid("INVALID_EVENT", "The ticket link must be an https:// URL");
		}
	}

	private static boolean isHttpsUrl(String value) {
		try {
			URI uri = URI.create(value);
			return "https".equals(uri.getScheme()) && uri.getHost() != null;
		}
		catch (IllegalArgumentException ex) {
			return false;
		}
	}

	/** F22: only WhatsApp and Telegram group invites, so the link can't send students anywhere else. */
	private static boolean isChatInvite(String value) {
		try {
			URI uri = URI.create(value);
			return "https".equals(uri.getScheme()) && uri.getPath() != null && uri.getPath().length() > 1
					&& ("chat.whatsapp.com".equals(uri.getHost()) || "t.me".equals(uri.getHost()));
		}
		catch (IllegalArgumentException ex) {
			return false;
		}
	}

	private static String description(EventDetails d) {
		return d.description() == null ? "" : d.description().trim();
	}

	private EventView view(Event event, CurrentUser user) {
		String categoryName = categories.findById(event.categoryId()).map(Category::name).orElse(null);
		boolean going = subscriptions.exists(event.id(), user.id());
		EventView view = withHost(new EventView(event, categoryName, subscriptions.countByEvent(event.id()), going,
				subscriptions.waitlistCount(event.id()), subscriptions.waitlistPosition(event.id(), user.id())),
				users.findById(event.organiserId()))
				.withFriendsGoing(subscriptions.friendsGoing(user.id(), List.of(event.id()))
						.getOrDefault(event.id(), List.of()));
		// F22: the creator and those going see each other's first names and the group chat link.
		if (!going && !event.isOrganisedBy(user.id())) {
			return view;
		}
		// The host of a plan is shown on their own (hostName), so they are never listed twice.
		List<UUID> others = subscriptions.participants(event.id()).stream()
				.filter(id -> event.kind() != EventKind.PLAN || !event.isOrganisedBy(id)).toList();
		return view.withParticipants(users.participants(others).stream()
				.sorted(Comparator.comparing(Participant::firstName)).toList());
	}

	/**
	 * Who posted the event: their first name, and for an organiser the association or programme they represent, or
	 * null when they publish as themselves (rule 4).
	 */
	private static EventView withHost(EventView view, Optional<User> host) {
		String firstName = host.map(User::name).map(Person::firstName).orElse(null);
		String organisation = host.map(User::organisationName).filter(name -> !name.isBlank()).orElse(null);
		return view.withHost(firstName, organisation);
	}

}
