package pt.labdsof.events.coreapi.store;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import pt.labdsof.events.coreapi.domain.Category;

public interface CategoryStore {

	Optional<Category> findById(UUID id);

	Optional<Category> findByName(String name);

	List<Category> findAll();

	void save(Category category);

}
