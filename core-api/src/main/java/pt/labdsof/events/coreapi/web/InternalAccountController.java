package pt.labdsof.events.coreapi.web;

import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.service.AccountService;

/** Only for the {@code expire-accounts} function, with the internal-call secret (ADR-012, {@code SecurityConfig}). */
@RestController
@Profile("postgres")
class InternalAccountController {
	private final AccountService accounts;

	InternalAccountController(AccountService accounts) {
		this.accounts = accounts;
	}

	@PostMapping("/internal/accounts/{id}/expire")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void expire(@PathVariable UUID id) {
		accounts.expire(id);
	}
}
