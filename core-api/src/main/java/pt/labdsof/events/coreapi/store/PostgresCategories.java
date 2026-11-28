package pt.labdsof.events.coreapi.store;

import java.util.UUID;
import java.util.List;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Category;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
class PostgresCategories implements CategoryStore {

    private final JdbcClient jdbc;

    PostgresCategories(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Category> findById(UUID id) {
        return jdbc.sql("select * from core.categories where id = ?").param(id).query(Category.class).optional();
    }

    @Override
    public Optional<Category> findByName(String name) {
        return jdbc.sql("select * from core.categories where lower(name) = lower(?)")
                .param(name.trim()).query(Category.class).optional();
    }

    @Override
    public List<Category> findAll() {
        return jdbc.sql("select * from core.categories").query(Category.class).list();
    }

    @Override
    public void save(Category category) {
        try {
            jdbc.sql("""
                    insert into core.categories (id, name, approved) values (?, ?, ?)
                    on conflict (id) do update set name = excluded.name, approved = excluded.approved
                    """).params(category.id(), category.name(), category.approved()).update();
        } catch (DuplicateKeyException duplicate) {
            throw ApiException.conflict("CATEGORY_EXISTS", "A category with that name already exists");
        }
    }
}
