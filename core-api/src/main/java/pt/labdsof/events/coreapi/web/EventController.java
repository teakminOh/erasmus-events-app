package pt.labdsof.events.coreapi.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventKind;
import pt.labdsof.events.coreapi.domain.Participant;
import pt.labdsof.events.coreapi.domain.Place;
import pt.labdsof.events.coreapi.service.EventService;
import pt.labdsof.events.coreapi.service.EventService.EventDetails;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.FeedFilter;
import pt.labdsof.events.coreapi.domain.Friend;

/** Events (F3, F4, F5, F17) and subscriptions (F6), as in the API outline of 07-technical-design.md. */
@RestController
@RequestMapping("/api/v1/events")
class EventController {

	private final EventService events;

	EventController(EventService events) {
		this.events = events;
	}

	record PlaceBody(@NotBlank @Size(max = 120) String name, @Size(max = 200) String address) {

		Place toPlace() {
			return new Place(name.trim(), address == null ? "" : address.trim());
		}

	}

	record CreateEventRequest(@NotBlank @Size(max = 120) String title, @Size(max = 2000) String description,
			@NotNull Instant startsAt, @NotNull Instant endsAt, @NotNull @Valid PlaceBody place,
			@NotNull UUID categoryId, @NotNull @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal price,
			@Size(max = 500) String ticketLink, @Min(0) @Max(EventService.MAX_CAPACITY) Integer capacity,
			@Size(max = 300) String chatLink) {

		EventDetails toDetails() {
			return new EventDetails(title, description, startsAt, endsAt, place.toPlace(), categoryId, price,
					ticketLink, capacity, chatLink);
		}

	}

	/** Every field is optional: only the ones sent are changed. An empty {@code chatLink} removes it. */
	record UpdateEventRequest(@Size(min = 1, max = 120) String title, @Size(max = 2000) String description,
			Instant startsAt, Instant endsAt, @Valid PlaceBody place, UUID categoryId,
			@PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal price, @Size(max = 500) String ticketLink,
			@Min(0) @Max(EventService.MAX_CAPACITY) Integer capacity, @Size(max = 300) String chatLink) {

		EventDetails toDetails() {
			return new EventDetails(title, description, startsAt, endsAt, place == null ? null : place.toPlace(),
					categoryId, price, ticketLink, capacity, chatLink);
		}

	}

	record CategoryRef(UUID id, String name) {
	}

	/**
	 * {@code participants} and {@code chatLink} are only filled for the creator and students going (F22); for
	 * everyone else, and in the feed, they are null. {@code friendsGoing} has first names only (F9), and
	 * {@code friends} has the same people, with what their photo needs.
	 */
	record EventResponse(UUID id, String title, String description, Instant startsAt, Instant endsAt, Place place,
			CategoryRef category, BigDecimal price, String ticketLink, String status, UUID organiserId,
			int goingCount, boolean subscribed, Instant changedAt, String organisationName, String kind,
			String hostName, Integer capacity, Integer placesLeft, int waitlistCount, Integer waitlistPosition,
			String myStatus, List<Participant> participants, String chatLink, List<String> friendsGoing, List<Friend> friends) {

		static EventResponse of(EventView view) {
			Event e = view.event();
			return new EventResponse(e.id(), e.title(), e.description(), e.startsAt(), e.endsAt(), e.place(),
					new CategoryRef(e.categoryId(), view.categoryName()), e.price(), e.ticketLink(), e.status().name(),
					e.organiserId(), view.goingCount(), view.subscribed(), e.changedAt(), view.organisationName(),
					e.kind().name(), view.hostName(), e.capacity(),
					e.capacity() == null ? null : Math.max(0, e.capacity() - view.goingCount()), view.waitlistCount(),
					view.waitlistPosition(),
					view.subscribed() ? "GOING" : view.waitlistPosition() != null ? "WAITLISTED" : "NONE",
					view.participants(), view.visibleChatLink(),
					view.friendsGoing().stream().map(Friend::firstName).toList(), view.friendsGoing());
		}

	}

	record EventPage(List<EventResponse> items, UUID nextCursor) {
	}

	record HiddenState(boolean hidden) { }

	@PutMapping("/{id}/hidden")
	HiddenState hide(CurrentUser user, @PathVariable UUID id) {
		events.setHidden(user, id, true);
		return new HiddenState(true);
	}

	@DeleteMapping("/{id}/hidden")
	HiddenState unhide(CurrentUser user, @PathVariable UUID id) {
		events.setHidden(user, id, false);
		return new HiddenState(false);
	}

	@GetMapping
	EventPage feed(CurrentUser user, @RequestParam(required = false) List<UUID> category,
			@RequestParam(required = false) String q,
			@RequestParam(required = false) String place, @RequestParam(required = false) Instant from,
			@RequestParam(required = false) Instant to, @RequestParam(required = false) BigDecimal maxPrice,
			@RequestParam(required = false) UUID cursor, @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
			@RequestParam(required = false) EventKind kind, @RequestParam(defaultValue = "false") boolean duringMyStay,
			@RequestParam(defaultValue = "false") boolean friendsGoing,
			@RequestParam(defaultValue = "false") boolean mine) {
		EventService.Page page = events.feed(user,
				new FeedFilter(category, q, place, from, to, maxPrice, kind, friendsGoing, mine), duringMyStay, cursor, limit);
		return new EventPage(page.items().stream().map(EventResponse::of).toList(), page.nextCursor());
	}

	@GetMapping("/{id}")
	EventResponse get(CurrentUser user, @PathVariable UUID id) {
		return EventResponse.of(events.get(user, id));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	EventResponse create(CurrentUser user, @Valid @RequestBody CreateEventRequest request) {
		return EventResponse.of(events.create(user, request.toDetails()));
	}

	@PatchMapping("/{id}")
	EventResponse update(CurrentUser user, @PathVariable UUID id, @Valid @RequestBody UpdateEventRequest request) {
		return EventResponse.of(events.update(user, id, request.toDetails()));
	}

	@PostMapping("/{id}/cancel")
	EventResponse cancel(CurrentUser user, @PathVariable UUID id) {
		return EventResponse.of(events.cancel(user, id));
	}

	@PutMapping("/{id}/subscription")
	EventResponse subscribe(CurrentUser user, @PathVariable UUID id) {
		return EventResponse.of(events.subscribe(user, id));
	}

	@DeleteMapping("/{id}/subscription")
	EventResponse unsubscribe(CurrentUser user, @PathVariable UUID id) {
		return EventResponse.of(events.unsubscribe(user, id));
	}

}
