package pt.labdsof.events.coreapi.store;

import java.util.List;
import java.util.Comparator;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;
import org.springframework.context.annotation.Profile;

import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.Event;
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
		private final Map<UUID, List<UUID>> interests = new ConcurrentHashMap<>();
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
			return StudentProfile.of(user, interests.getOrDefault(id, List.of()));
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
			interests.put(id, next.interests());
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
			return byId.values().stream().filter(event -> event.isActive(now)).filter(filter::matches)
					.filter(event -> !hiddenEvents.contains(new Hidden(viewer, event.id())))
					.filter(event -> after == null || ORDER.compare(event, after) > 0)
					.sorted(ORDER).limit(limit).map(event -> new EventView(event,
							categories.findById(event.categoryId()).map(Category::name).orElse(null),
							subscriptions.countByEvent(event.id()), subscriptions.exists(event.id(), viewer))).toList();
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

		@Override
		public boolean add(UUID eventId, UUID userId) {
			return usersByEvent.computeIfAbsent(eventId, id -> ConcurrentHashMap.newKeySet()).add(userId);
		}

		@Override
		public void remove(UUID eventId, UUID userId) {
			Set<UUID> users = usersByEvent.get(eventId);
			if (users != null) {
				users.remove(userId);
			}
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
