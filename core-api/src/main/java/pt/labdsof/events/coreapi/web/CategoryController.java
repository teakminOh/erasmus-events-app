package pt.labdsof.events.coreapi.web;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.service.CategoryService;

/** Categories (F11). */
@RestController
@RequestMapping("/api/v1/categories")
class CategoryController {

	private final CategoryService categories;

	CategoryController(CategoryService categories) {
		this.categories = categories;
	}

	record SuggestRequest(@NotBlank @Size(max = 40) String name) {
	}

	@GetMapping
	List<Category> list(CurrentUser user) {
		return categories.list(user);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Category suggest(CurrentUser user, @Valid @RequestBody SuggestRequest request) {
		return categories.suggest(user, request.name());
	}

	@PostMapping("/{id}/approve")
	Category approve(CurrentUser user, @PathVariable UUID id) {
		return categories.approve(user, id);
	}

}
