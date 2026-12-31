package pt.labdsof.events.coreapi.store;

import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Comparator;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import org.springframework.stereotype.Component;
import org.springframework.context.annotation.Profile;

import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.FeedFilter;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.StudentProfile;
import pt.labdsof.events.coreapi.common.ApiException;

/**
 * In-memory stores for the walking skeleton: data is lost on restart. Each store is an interface, so the
 * PostgreSQL implementations (ADR-004) can replace these without changing the services.
 */
public final class InMemoryStores {

	private InMemoryStores() {
	}

	@Component
	@Profile("!postgres")
	public static class Users implements UserStore {

		private final Map<UUID, User> byId = new ConcurrentHashMap<>();
		private final Map<UUID, StudentProfile> profiles = new ConcurrentHashMap<>();
		private final CategoryStore categories;

		public Users(CategoryStore categories) {
			this.categories = categories;
		}

		@Override
		public Optional<User> findById(UUID id) {
			return Optional.ofNullable(byId.get(id));
		}

		@Override
		public Optional<User> findByEmail(String schoolEmail) {
			return byId.values().stream().filter(u -> u.schoolEmail().equalsIgnoreCase(schoolEmail)).findFirst();
		}

		@Override
		public synchronized void save(User user) {
			byId.put(user.id(), user);
		}

		@Override
		public synchronized StudentProfile profile(UUID id) {
			User user = findById(id).orElseThrow(() -> ApiException.notFound("User"));
			StudentProfile saved = profiles.get(id);
			return saved == null ? StudentProfile.of(user, List.of(), null, List.of(), false, false, null, null,
							List.of())
					: StudentProfile.of(user, saved.interests(), saved.homeCountry(), saved.languages(),
							saved.personalisationEnabled(), saved.discoverable(), saved.instagram(), saved.whatsapp(),
							saved.prompts());
		}

		@Override
		public synchronized StudentProfile updateProfile(UUID id, MobilityUpdate changes) {
			User user = findById(id).orElseThrow(() -> ApiException.notFound("User"));
			if (!user.isActive()) {
				throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE", "This account is not active");
			}
			StudentProfile next = changes.apply(profile(id));
			if (changes.interests() != null && next.interests().stream()
					.anyMatch(category -> categories.findById(category).filter(Category::approved).isEmpty())) {
				throw MobilityUpdate.invalidInterest();
			}
			save(new User(id, user.name(), user.schoolEmail(), user.passwordHash(), user.role(),
					user.organisationName(), user.status(), next.arrivalDate(), next.departureDate()));
			profiles.put(id, next);
			return next;
		}

	}

	@Component
	@Profile("!postgres")
	public static class Categories implements CategoryStore {

		private final Map<UUID, Category> byId = new ConcurrentHashMap<>();

		@Override
		public Optional<Category> findById(UUID id) {
			return Optional.ofNullable(byId.get(id));
		}

		@Override
		public Optional<Category> findByName(String name) {
			String key = name.trim().toLowerCase(Locale.ROOT);
			return byId.values().stream().filter(c -> c.name().toLowerCase(Locale.ROOT).equals(key)).findFirst();
		}

		@Override
		public List<Category> findAll() {
			return List.copyOf(byId.values());
		}

		@Override
		public void save(Category category) {
			byId.put(category.id(), category);
		}

	}

	@Component
	@Profile("!postgres")
	public static class Events implements EventStore {
		private static final Comparator<Event> ORDER = Comparator.comparing(Event::startsAt)
				.thenComparing(event -> event.id().toString());
		private final CategoryStore categories;
		private final SubscriptionStore subscriptions;
		private record Hidden(UUID viewer, UUID event) { }
		private final Set<Hidden> hiddenEvents = ConcurrentHashMap.newKeySet();

		public Events(CategoryStore categories, SubscriptionStore subscriptions) {
			this.categories = categories;
			this.subscriptions = subscriptions;
		}

		private final Map<UUID, Event> byId = new ConcurrentHashMap<>();

		@Override
		public Optional<Event> findById(UUID id) {
			return Optional.ofNullable(byId.get(id));
		}

		@Override
		public List<EventView> feed(UUID viewer, FeedFilter filter, Instant now, Event after, int limit) {
			if (filter.friendsGoing()) {
				return List.of(); // friends exist only in PostgreSQL
			}
			return byId.values().stream().filter(filter::matches)
					.filter(event -> filter.mine() ? isMine(event, viewer, now)
							: event.isActive(now) && (event.isOrganisedBy(viewer)
									|| !hiddenEvents.contains(new Hidden(viewer, event.id()))))
					.filter(event -> after == null || ORDER.compare(event, after) > 0)
					.sorted(ORDER).limit(limit).map(event -> new EventView(event,
							categories.findById(event.categoryId()).map(Category::name).orElse(null),
							subscriptions.countByEvent(event.id()), subscriptions.exists(event.id(), viewer),
							subscriptions.waitlistCount(event.id()), subscriptions.waitlistPosition(event.id(), viewer)))
					.toList();
		}

		/** Also when it was cancelled, until it would have ended. */
		private boolean isMine(Event event, UUID viewer, Instant now) {
			return event.status() != EventStatus.REMOVED && !event.hasEnded(now)
					&& (event.isOrganisedBy(viewer) || subscriptions.exists(event.id(), viewer)
							|| subscriptions.waitlistPosition(event.id(), viewer) != null);
		}

		@Override
		public void setHidden(UUID viewer, UUID event, boolean hidden) {
			Hidden choice = new Hidden(viewer, event);
			if (hidden) {
				hiddenEvents.add(choice);
			} else {
				hiddenEvents.remove(choice);
			}
		}

		@Override
		public void save(Event event) {
			byId.put(event.id(), event);
		}

	}

	@Component
	@Profile("!postgres")
	public static class Subscriptions implements SubscriptionStore {

		private final Map<UUID, Set<UUID>> usersByEvent = new ConcurrentHashMap<>();
		/** Waiting students per event, in the order they joined. */
		private final Map<UUID, Set<UUID>> waitlists = new ConcurrentHashMap<>();
		/** Who moved up from a waitlist, in order. The email itself is queued only in PostgreSQL. */
		private final List<UUID> promoted = new CopyOnWriteArrayList<>();

		private Set<UUID> waitlist(UUID eventId) {
			return waitlists.computeIfAbsent(eventId, id -> Collections.synchronizedSet(new LinkedHashSet<>()));
		}

		@Override
		public List<UUID> participants(UUID eventId) {
			return List.copyOf(usersByEvent.getOrDefault(eventId, Set.of()));
		}

		@Override
		public boolean addToWaitlist(UUID eventId, UUID userId) {
			return waitlist(eventId).add(userId);
		}

		@Override
		public boolean removeFromWaitlist(UUID eventId, UUID userId) {
			return waitlist(eventId).remove(userId);
		}

		@Override
		public int waitlistCount(UUID eventId) {
			return waitlist(eventId).size();
		}

		@Override
		public Integer waitlistPosition(UUID eventId, UUID userId) {
			Set<UUID> waiting = waitlist(eventId);
			synchronized (waiting) {
				int position = 1;
				for (UUID user : waiting) {
					if (user.equals(userId)) {
						return position;
					}
					position++;
				}
				return null;
			}
		}

		@Override
		public Optional<UUID> promoteNext(UUID eventId, String title) {
			Set<UUID> waiting = waitlist(eventId);
			synchronized (waiting) {
				Iterator<UUID> first = waiting.iterator();
				if (!first.hasNext()) {
					return Optional.empty();
				}
				UUID next = first.next();
				first.remove();
				add(eventId, next);
				promoted.add(next);
				return Optional.of(next);
			}
		}

		/** Who moved up from a waitlist, oldest first (for tests). */
		public List<UUID> promoted() {
			return List.copyOf(promoted);
		}

		@Override
		public boolean add(UUID eventId, UUID userId) {
			return usersByEvent.computeIfAbsent(eventId, id -> ConcurrentHashMap.newKeySet()).add(userId);
		}

		@Override
		public boolean remove(UUID eventId, UUID userId) {
			Set<UUID> users = usersByEvent.get(eventId);
			return users != null && users.remove(userId);
		}

		@Override
		public boolean exists(UUID eventId, UUID userId) {
			return usersByEvent.getOrDefault(eventId, Set.of()).contains(userId);
		}

		@Override
		public int countByEvent(UUID eventId) {
			return usersByEvent.getOrDefault(eventId, Set.of()).size();
		}

	}

}
