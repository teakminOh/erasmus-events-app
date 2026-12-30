package pt.labdsof.events.coreapi.store;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.Friend;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import pt.labdsof.events.coreapi.domain.Person;

@Repository
@Profile("postgres")
class PostgresSubscriptions implements SubscriptionStore {

	private final JdbcClient jdbc;

	PostgresSubscriptions(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public boolean add(UUID eventId, UUID userId) {
		return jdbc.sql("insert into core.subscriptions (event_id, user_id) values (?, ?) on conflict do nothing")
				.params(eventId, userId).update() == 1;
	}

	@Override
	public boolean remove(UUID eventId, UUID userId) {
		return jdbc.sql("delete from core.subscriptions where event_id = ? and user_id = ?").params(eventId, userId)
				.update() == 1;
	}

	@Override
	public boolean exists(UUID eventId, UUID userId) {
		return jdbc.sql("select exists(select 1 from core.subscriptions where event_id = ? and user_id = ?)")
				.params(eventId, userId).query(Boolean.class).single();
	}

	@Override
	public int countByEvent(UUID eventId) {
		return jdbc.sql("select count(*) from core.subscriptions where event_id = ?")
				.param(eventId).query(Integer.class).single();
	}

	@Override
	public List<UUID> participants(UUID eventId) {
		return jdbc.sql("select user_id from core.subscriptions where event_id = ?").param(eventId).query(UUID.class)
				.list();
	}

	@Override
	public Map<UUID, List<Friend>> friendsGoing(UUID viewer, Collection<UUID> events) {
		Map<UUID, List<Friend>> going = new HashMap<>();
		if (!events.isEmpty()) {
			jdbc.sql("with friends as (" + FriendSql.MY_FRIENDS + """
					) select s.event_id, friends.id, friends.name, p.photo is not null as has_photo
					from core.subscriptions s join friends on friends.id = s.user_id
					left join core.student_profiles p on p.user_id = friends.id
					where s.event_id in (:events) order by friends.name, friends.id
					""").param("me", viewer).param("events", events).query(rs -> {
						going.computeIfAbsent(rs.getObject("event_id", UUID.class), id -> new ArrayList<>())
								.add(new Friend(rs.getObject("id", UUID.class), Person.firstName(rs.getString("name")),
										rs.getBoolean("has_photo")));
					});
		}
		return going;
	}

	@Override
	public boolean addToWaitlist(UUID eventId, UUID userId) {
		return jdbc.sql("insert into core.waitlist (event_id, user_id) values (?, ?) on conflict do nothing")
				.params(eventId, userId).update() == 1;
	}

	@Override
	public boolean removeFromWaitlist(UUID eventId, UUID userId) {
		return jdbc.sql("delete from core.waitlist where event_id = ? and user_id = ?").params(eventId, userId)
				.update() == 1;
	}

	@Override
	public int waitlistCount(UUID eventId) {
		return jdbc.sql("select count(*) from core.waitlist where event_id = ?").param(eventId).query(Integer.class)
				.single();
	}

	@Override
	public Integer waitlistPosition(UUID eventId, UUID userId) {
		int position = jdbc.sql("""
				select count(*) from core.waitlist o join core.waitlist me on me.event_id = o.event_id
				where me.event_id = ? and me.user_id = ? and (o.joined_at, o.user_id) <= (me.joined_at, me.user_id)
				""").params(eventId, userId).query(Integer.class).single();
		return position > 0 ? position : null;
	}

	@Override
	public Optional<UUID> promoteNext(UUID eventId, String title) {
		// One statement: leave the waitlist, join, and queue the email (the outbox, as for event changes).
		// core_api may insert outbox rows but not read them, so the result comes from the "going" step.
		return jdbc.sql("""
				with next as (
					delete from core.waitlist where (event_id, user_id) = (
						select event_id, user_id from core.waitlist where event_id = :event
						order by joined_at, user_id limit 1)
					returning user_id
				), going as (
					insert into core.subscriptions (event_id, user_id) select :event, user_id from next
					returning user_id
				), mail as (
					insert into core.outbox (type, recipient_id, payload)
					select 'WAITLIST_PROMOTED', user_id,
						jsonb_build_object('v', 1, 'eventId', cast(:event as uuid), 'title', cast(:title as text))
					from going
				)
				select user_id from going
				""").param("event", eventId).param("title", title).query(UUID.class).optional();
	}
}
