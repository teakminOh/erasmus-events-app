package pt.labdsof.events.coreapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.store.InMemoryStores;

/** Rule 10: a suggested category is not visible until a moderator approves it. */
class CategoryServiceTest {

	private final CurrentUser student = new CurrentUser(UUID.randomUUID(), Role.STUDENT);
	private final CurrentUser moderator = new CurrentUser(UUID.randomUUID(), Role.MODERATOR);

	private CategoryService service;

	@BeforeEach
	void setUp() {
		InMemoryStores.Categories categories = new InMemoryStores.Categories();
		categories.save(new Category(UUID.randomUUID(), "Parties", true));
		service = new CategoryService(categories, new AttemptLimiter(Clock.systemUTC()));
	}

	@Test
	void aSuggestionIsHiddenUntilAModeratorApprovesIt() {
		Category suggestion = service.suggest(student, "Board games");

		assertThat(service.list(student)).extracting(Category::name).containsExactly("Parties");
		assertThat(service.list(moderator)).extracting(Category::name).containsExactly("Board games", "Parties");

		service.approve(moderator, suggestion.id());

		assertThat(service.list(student)).extracting(Category::name).containsExactly("Board games", "Parties");
	}

	@Test
	void onlyModeratorsApprove() {
		Category suggestion = service.suggest(student, "Board games");

		assertThatThrownBy(() -> service.approve(student, suggestion.id())).isInstanceOf(ApiException.class)
			.hasMessageContaining("moderators");
	}

	@Test
	void namesAreUniqueIgnoringCase() {
		assertThatThrownBy(() -> service.suggest(student, "  parties ")).isInstanceOfSatisfying(ApiException.class,
				ex -> assertThat(ex.code()).isEqualTo("CATEGORY_EXISTS"));
	}

	@Test
	void onePersonCanOnlySuggestAFewCategoriesADay() {
		for (int i = 0; i < CategoryService.SUGGESTIONS_PER_DAY; i++) {
			service.suggest(student, "Idea " + i);
		}
		assertThatThrownBy(() -> service.suggest(student, "One more")).isInstanceOfSatisfying(ApiException.class,
				ex -> assertThat(ex.code()).isEqualTo("TOO_MANY_ATTEMPTS"));
		assertThat(service.suggest(moderator, "One more").name()).isEqualTo("One more");
	}

}
