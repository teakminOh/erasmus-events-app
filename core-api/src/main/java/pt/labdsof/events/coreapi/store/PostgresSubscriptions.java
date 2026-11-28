package pt.labdsof.events.coreapi.store;

import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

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
    public void remove(UUID eventId, UUID userId) {
        jdbc.sql("delete from core.subscriptions where event_id = ? and user_id = ?").params(eventId, userId).update();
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
}
