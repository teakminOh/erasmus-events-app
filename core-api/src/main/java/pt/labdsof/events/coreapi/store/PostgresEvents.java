package pt.labdsof.events.coreapi.store;

import java.util.UUID;
import java.util.List;
import java.util.Optional;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.FeedFilter;
import org.springframework.jdbc.core.RowMapper;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventKind;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.Place;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
class PostgresEvents implements EventStore {

	private final JdbcClient jdbc;

	PostgresEvents(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	private static final RowMapper<Event> EVENT = (rs, row) -> new Event(
			rs.getObject("id", UUID.class), rs.getObject("organiser_id", UUID.class),
			rs.getObject("category_id", UUID.class), new Place(rs.getString("place_name"), rs.getString("place_address")),
			rs.getString("title"), rs.getString("description"), rs.getTimestamp("starts_at").toInstant(),
			rs.getTimestamp("ends_at").toInstant(), rs.getBigDecimal("price"), rs.getString("ticket_link"),
			EventStatus.valueOf(rs.getString("status")), instantOrNull(rs.getTimestamp("changed_at")),
			EventKind.valueOf(rs.getString("kind")), rs.getObject("capacity", Integer.class),
			rs.getString("chat_link"));

	private static Instant instantOrNull(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

	@Override
	public Optional<Event> findById(UUID id) {
		return jdbc.sql("select * from core.events where id = ?").param(id).query(EVENT).optional();
	}

	@Override
	public Optional<Event> findForUpdate(UUID id) {
		return jdbc.sql("select * from core.events where id = ? for update").param(id).query(EVENT).optional();
	}

	@Override
	public List<EventView> feed(UUID viewer, FeedFilter filter, Instant now, Event after, int limit) {
		StringBuilder query = new StringBuilder("""
				select e.*, c.name as category_name,
					(select count(*) from core.subscriptions s where s.event_id = e.id) as going_count,
					exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = :viewer) as subscribed,
					(select count(*) from core.waitlist w where w.event_id = e.id) as waitlist_count,
					(select count(*) from core.waitlist o join core.waitlist me on me.event_id = o.event_id
						where me.event_id = e.id and me.user_id = :viewer
						and (o.joined_at, o.user_id) <= (me.joined_at, me.user_id)) as waitlist_position
				from core.events e join core.categories c on c.id = e.category_id
				where e.ends_at > :now
				""");
		if (filter.mine()) {
			// Hiding an event keeps it out of the feed. It doesn't take back that the student is going. A cancelled one
			// stays until it would have ended, so nobody wonders where it went.
			query.append("""
					 and e.status in ('PUBLISHED', 'CANCELLED') and (e.organiser_id = :viewer
						or exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = :viewer)
						or exists (select from core.waitlist w where w.event_id = e.id and w.user_id = :viewer))
					""");
		} else {
			// Nobody can lose their own event by hiding it.
			query.append("""
					 and e.status = 'PUBLISHED' and (e.organiser_id = :viewer
						or not exists (select from core.hidden_events h where h.event_id = e.id and h.user_id = :viewer))
					""");
		}
		Map<String, Object> params = new HashMap<>(Map.of("viewer", viewer, "now", Timestamp.from(now), "limit", limit));
		if (!filter.categories().isEmpty()) {
			query.append(" and e.category_id in (:categories)");
			params.put("categories", filter.categories());
		}
		if (filter.query() != null) {
			query.append(" and (strpos(lower(e.title), lower(:q)) > 0 or strpos(lower(e.description), lower(:q)) > 0)");
			params.put("q", filter.query());
		}
		if (filter.place() != null) {
			query.append(" and strpos(lower(e.place_name), lower(:place)) > 0");
			params.put("place", filter.place());
		}
		if (filter.from() != null) {
			query.append(" and e.ends_at >= :fromTime");
			params.put("fromTime", Timestamp.from(filter.from()));
		}
		if (filter.to() != null) {
			query.append(" and e.starts_at <= :toTime");
			params.put("toTime", Timestamp.from(filter.to()));
		}
		if (filter.maxPrice() != null) {
			query.append(" and e.price <= :price");
			params.put("price", filter.maxPrice());
		}
		if (filter.kind() != null) {
			query.append(" and e.kind = :kind");
			params.put("kind", filter.kind().name());
		}
		if (filter.friendsGoing()) {
			// "For you" counts the friends the same way: the host of a plan is always there.
			query.append(" and exists (select from (" + FriendSql.MY_FRIENDS + """
					) friend where (e.kind = 'PLAN' and e.organiser_id = friend.id) or exists (select from core.subscriptions s
						where s.event_id = e.id and s.user_id = friend.id))
					""");
			params.put("me", viewer);
		}
		if (after != null) {
			query.append(" and (e.starts_at, e.id) > (:afterTime, :afterId)");
			params.put("afterTime", Timestamp.from(after.startsAt()));
			params.put("afterId", after.id());
		}
		query.append(" order by e.starts_at, e.id limit :limit");
		return jdbc.sql(query.toString()).params(params).query((rs, row) -> new EventView(EVENT.mapRow(rs, row),
				rs.getString("category_name"), rs.getInt("going_count"), rs.getBoolean("subscribed"),
				rs.getInt("waitlist_count"), rs.getInt("waitlist_position") > 0 ? rs.getInt("waitlist_position") : null))
				.list();
	}

	@Override
	public void setHidden(UUID viewer, UUID event, boolean hidden) {
		if (hidden) {
			jdbc.sql("insert into core.hidden_events (user_id, event_id) values (?, ?) on conflict do nothing")
					.params(viewer, event).update();
		} else {
			jdbc.sql("delete from core.hidden_events where user_id = ? and event_id = ?").params(viewer, event).update();
		}
	}

	@Override
	public void save(Event event) {
		jdbc.sql("""
				insert into core.events (id, organiser_id, category_id, place_name, place_address, title, description,
					starts_at, ends_at, price, ticket_link, status, changed_at, kind, capacity, chat_link)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				on conflict (id) do update set category_id = excluded.category_id, place_name = excluded.place_name,
					place_address = excluded.place_address, title = excluded.title, description = excluded.description,
					starts_at = excluded.starts_at, ends_at = excluded.ends_at, price = excluded.price,
					ticket_link = excluded.ticket_link, status = excluded.status, changed_at = excluded.changed_at,
					capacity = excluded.capacity, chat_link = excluded.chat_link
				""").params(event.id(), event.organiserId(), event.categoryId(), event.place().name(),
						event.place().address(), event.title(), event.description(), Timestamp.from(event.startsAt()),
						Timestamp.from(event.endsAt()), event.price(), event.ticketLink(), event.status().name(),
						event.changedAt() == null ? null : Timestamp.from(event.changedAt()), event.kind().name(),
						event.capacity(), event.chatLink()).update();
	}
}
