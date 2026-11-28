package pt.labdsof.events.coreapi.store;

import java.util.List;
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
import pt.labdsof.events.coreapi.domain.User;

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

		@Override
		public Optional<User> findById(UUID id) {
			return Optional.ofNullable(byId.get(id));
		}

		@Override
		public Optional<User> findByEmail(String schoolEmail) {
			return byId.values().stream().filter(u -> u.schoolEmail().equalsIgnoreCase(schoolEmail)).findFirst();
		}

		@Override
		public void save(User user) {
			byId.put(user.id(), user);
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

		private final Map<UUID, Event> byId = new ConcurrentHashMap<>();

		@Override
		public Optional<Event> findById(UUID id) {
			return Optional.ofNullable(byId.get(id));
		}

		@Override
		public List<Event> findAll() {
			return List.copyOf(byId.values());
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
