package pt.labdsof.events.coreapi.web;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.service.AccountService;

/** #16: the signed-in user deletes their account (rule 18) or clears their history (rule 17). */
@RestController
@Profile("postgres")
@RequestMapping("/api/v1/me")
class AccountController {
	private final AccountService accounts;

	AccountController(AccountService accounts) {
		this.accounts = accounts;
	}

	@DeleteMapping
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(CurrentUser user) {
		accounts.delete(user.id());
	}

	@DeleteMapping("/history")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void clearHistory(CurrentUser user) {
		accounts.clearHistory(user.id());
	}
}
