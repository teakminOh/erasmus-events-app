package pt.labdsof.events.coreapi.store;

import java.util.UUID;
import java.util.Optional;
import pt.labdsof.events.coreapi.domain.User;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
class PostgresUsers implements UserStore {

    private final JdbcClient jdbc;

    PostgresUsers(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<User> findById(UUID id) {
        return jdbc.sql("select * from core.users where id = ?").param(id).query(User.class).optional();
    }

    @Override
    public Optional<User> findByEmail(String email) {
        return jdbc.sql("select * from core.users where lower(school_email) = lower(?)")
                .param(email).query(User.class).optional();
    }

    @Override
    public void save(User user) {
        jdbc.sql("""
                insert into core.users (id, name, school_email, password_hash, role, organisation_name,
                    status, arrival_date, departure_date) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (id) do update set name = excluded.name, school_email = excluded.school_email,
                    password_hash = excluded.password_hash, role = excluded.role,
                    organisation_name = excluded.organisation_name, status = excluded.status,
                    arrival_date = excluded.arrival_date, departure_date = excluded.departure_date
                """).params(user.id(), user.name(), user.schoolEmail(), user.passwordHash(), user.role().name(),
                        user.organisationName(), user.status().name(), user.arrivalDate(), user.departureDate()).update();
    }
}
