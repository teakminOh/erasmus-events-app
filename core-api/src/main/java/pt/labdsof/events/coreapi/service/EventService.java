package pt.labdsof.events.coreapi.service;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.Place;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.store.CategoryStore;
import pt.labdsof.events.coreapi.store.EventStore;
import pt.labdsof.events.coreapi.store.SubscriptionStore;

/**
 * Events and subscriptions: feed (F4), filters (F5), create/edit/cancel (F3), subscribe (F6) and the going count
 * (F17). Rule numbers refer to "Main business rules" in 07-technical-design.md.
 */
@Service
public class EventService {

	private static final Comparator<Event> FEED_ORDER = Comparator.comparing(Event::startsAt)
		.thenComparing(Event::id);

	private final EventStore events;
	private final CategoryStore categories;
	private final SubscriptionStore subscriptions;
	private final Clock clock;

	public EventService(EventStore events, CategoryStore categories, SubscriptionStore subscriptions, Clock clock) {
		this.events = events;
		this.categories = categories;
		this.subscriptions = subscriptions;
		this.clock = clock;
	}

	/** What the organiser sends to create or edit an event. */
	public record EventDetails(String title, String description, Instant startsAt, Instant endsAt, Place place,
			UUID categoryId, BigDecimal price, String ticketLink) {
	}

	/** Feed filters (F5); every field is optional. */
	public record FeedFilter(UUID categoryId, String place, Instant from, Instant to, BigDecimal maxPrice) {

		public static final FeedFilter NONE = new FeedFilter(null, null, null, null, null);

	}

	/** An event as the API shows it, with the going count and whether the current user is going (rule 9). */
	public record EventView(Event event, String categoryName, int goingCount, boolean subscribed) {
	}

	public record Page(List<EventView> items, UUID nextCursor) {
		public Page {
			items = List.copyOf(items);
		}
	}

	// ---------- feed ----------

	/** Chronological feed of active events (F4), with filters (F5) and cursor pagination. */
	public Page feed(CurrentUser user, FeedFilter filter, UUID cursor, int limit) {
		Instant now = clock.instant();
		Stream<Event> active = events.findAll().stream().filter(e -> e.isActive(now)).filter(e -> matches(e, filter));
		List<Event> sorted = active.sorted(FEED_ORDER).toList();

		int start = 0;
		if (cursor != null) {
			Event after = events.findById(cursor).orElseThrow(() -> ApiException.invalid("INVALID_CURSOR", "Unknown cursor"));
			start = (int) sorted.stream().filter(e -> FEED_ORDER.compare(e, after) <= 0).count();
		}
		List<Event> page = sorted.subList(start, Math.min(start + limit, sorted.size()));
		boolean hasMore = start + limit < sorted.size();
		return new Page(page.stream().map(e -> view(e, user)).toList(),
				hasMore ? page.get(page.size() - 1).id() : null);
	}

	public EventView get(CurrentUser user, UUID eventId) {
		return view(visibleEvent(eventId), user);
	}

	// ---------- organiser actions ----------

	/** Only organisers create events (rule 2), and every event follows rule 5. */
	public EventView create(CurrentUser user, EventDetails details) {
		if (!user.is(Role.ORGANISER)) {
			throw ApiException.forbidden("NOT_ORGANISER", "Only verified organisers can create events");
		}
		validate(details);
		if (!details.startsAt().isAfter(clock.instant())) {
			throw ApiException.invalid("INVALID_EVENT", "The event must start in the future");
		}
		Event event = new Event(UUID.randomUUID(), user.id(), details.categoryId(), details.place(),
				details.title().trim(), description(details), details.startsAt(), details.endsAt(), details.price(),
				details.ticketLink(), EventStatus.PUBLISHED);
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
				changes.ticketLink() != null ? changes.ticketLink() : event.ticketLink());
		validate(details);
		Event updated = event.withDetails(details.categoryId(), details.place(), details.title().trim(),
				description(details), details.startsAt(), details.endsAt(), details.price(), details.ticketLink());
		events.save(updated);
		// Later: in the same transaction, add EVENT_CHANGED outbox rows for the subscribers (ADR-006).
		return view(updated, user);
	}

	@Transactional
	public EventView cancel(CurrentUser user, UUID eventId) {
		Event cancelled = ownEditableEvent(user, eventId).cancel();
		events.save(cancelled);
		// Later: in the same transaction, add EVENT_CANCELLED outbox rows for the subscribers (ADR-006).
		return view(cancelled, user);
	}

	// ---------- subscriptions ----------

	/** A user can subscribe only once, and only while the event is published and has not ended (rule 6). */
	@Transactional
	public EventView subscribe(CurrentUser user, UUID eventId) {
		Event event = lockVisibleEvent(eventId);
		if (!event.isActive(clock.instant())) {
			throw ApiException.conflict("EVENT_NOT_OPEN", "You can only subscribe to published events that have not ended");
		}
		if (!subscriptions.add(eventId, user.id())) {
			throw ApiException.conflict("ALREADY_SUBSCRIBED", "You are already subscribed to this event");
		}
		return view(event, user);
	}

	/** Idempotent: unsubscribing when not subscribed does nothing. */
	@Transactional
	public EventView unsubscribe(CurrentUser user, UUID eventId) {
		Event event = lockVisibleEvent(eventId);
		subscriptions.remove(eventId, user.id());
		return view(event, user);
	}

	// ---------- helpers ----------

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

	private static String description(EventDetails d) {
		return d.description() == null ? "" : d.description().trim();
	}

	private static boolean matches(Event e, FeedFilter f) {
		return (f.categoryId() == null || f.categoryId().equals(e.categoryId()))
				&& (f.place() == null || e.place().name().toLowerCase(Locale.ROOT).contains(f.place().toLowerCase(Locale.ROOT)))
				&& (f.from() == null || !e.endsAt().isBefore(f.from()))
				&& (f.to() == null || !e.startsAt().isAfter(f.to()))
				&& (f.maxPrice() == null || e.price().compareTo(f.maxPrice()) <= 0);
	}

	private EventView view(Event event, CurrentUser user) {
		String categoryName = categories.findById(event.categoryId()).map(Category::name).orElse(null);
		return new EventView(event, categoryName, subscriptions.countByEvent(event.id()),
				subscriptions.exists(event.id(), user.id()));
	}

}
