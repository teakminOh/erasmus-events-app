package pt.labdsof.events.coreapi.store;

import java.util.UUID;
import java.util.List;
import java.util.Optional;
import java.sql.Timestamp;
import org.springframework.jdbc.core.RowMapper;
import pt.labdsof.events.coreapi.domain.Event;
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
            EventStatus.valueOf(rs.getString("status")));

    @Override
    public Optional<Event> findById(UUID id) {
        return jdbc.sql("select * from core.events where id = ?").param(id).query(EVENT).optional();
    }

    @Override
    public Optional<Event> findForUpdate(UUID id) {
        return jdbc.sql("select * from core.events where id = ? for update").param(id).query(EVENT).optional();
    }

    @Override
    public List<Event> findAll() {
        return jdbc.sql("select * from core.events").query(EVENT).list();
    }

    @Override
    public void save(Event event) {
        jdbc.sql("""
                insert into core.events (id, organiser_id, category_id, place_name, place_address, title, description,
                    starts_at, ends_at, price, ticket_link, status) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (id) do update set category_id = excluded.category_id, place_name = excluded.place_name,
                    place_address = excluded.place_address, title = excluded.title, description = excluded.description,
                    starts_at = excluded.starts_at, ends_at = excluded.ends_at, price = excluded.price,
                    ticket_link = excluded.ticket_link, status = excluded.status
                """).params(event.id(), event.organiserId(), event.categoryId(), event.place().name(),
                        event.place().address(), event.title(), event.description(), Timestamp.from(event.startsAt()),
                        Timestamp.from(event.endsAt()), event.price(), event.ticketLink(), event.status().name()).update();
    }
}
