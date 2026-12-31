package pt.labdsof.events.coreapi.service;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.store.CategoryStore;

/** Categories (F11): students suggest, moderators approve, and only approved ones are visible (rule 10). */
@Service
public class CategoryService {

	static final int SUGGESTIONS_PER_DAY = 5;

	private final CategoryStore categories;
	private final AttemptLimiter limiter;

	public CategoryService(CategoryStore categories, AttemptLimiter limiter) {
		this.categories = categories;
		this.limiter = limiter;
	}

	/** Approved categories for everyone; moderators also see the pending suggestions to review them. */
	public List<Category> list(CurrentUser user) {
		return categories.findAll()
			.stream()
			.filter(c -> c.approved() || user.is(Role.MODERATOR))
			.sorted(Comparator.comparing(Category::name, String.CASE_INSENSITIVE_ORDER))
			.toList();
	}

	public Category suggest(CurrentUser user, String name) {
		String trimmed = name.trim();
		if (categories.findByName(trimmed).isPresent()) {
			throw ApiException.conflict("CATEGORY_EXISTS", "A category with this name already exists");
		}
		limiter.take("categories:" + user.id(), SUGGESTIONS_PER_DAY, Duration.ofDays(1));
		Category category = new Category(UUID.randomUUID(), trimmed, false);
		categories.save(category);
		return category;
	}

	public Category approve(CurrentUser user, UUID categoryId) {
		if (!user.is(Role.MODERATOR)) {
			throw ApiException.forbidden("FORBIDDEN", "Only moderators can approve categories");
		}
		Category approved = categories.findById(categoryId)
			.orElseThrow(() -> ApiException.notFound("Category"))
			.approve();
		categories.save(approved);
		return approved;
	}

}
