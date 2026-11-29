package pt.labdsof.events.coreapi.web;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.service.VerificationService;
import pt.labdsof.events.coreapi.service.VerificationService.Decision;
import pt.labdsof.events.coreapi.service.VerificationService.Request;
import pt.labdsof.events.coreapi.service.VerificationService.Upload;

@RestController
@Profile("postgres")
@RequestMapping("/api/v1/verification-requests")
class VerificationController {
	private final VerificationService service;

	VerificationController(VerificationService service) {
		this.service = service;
	}

	record Submission(@Size(max = 160) String organisationName) { }
	record Verdict(@NotNull Decision decision, @Size(max = 500) String reason) { }
	record Card(String url) { }

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Upload submit(CurrentUser user, @RequestBody @Valid Submission body) {
		return service.submit(user, body.organisationName());
	}

	@GetMapping("/mine")
	List<Request> mine(CurrentUser user) {
		return service.mine(user);
	}

	@GetMapping
	List<Request> pending(CurrentUser user, @RequestParam(defaultValue = "PENDING") String status) {
		if (!"PENDING".equals(status)) {
			throw ApiException.invalid("INVALID_STATUS", "The queue supports PENDING requests");
		}
		return service.pending(user);
	}

	@GetMapping("/{id}/id-card-url")
	Card card(CurrentUser user, @PathVariable UUID id) {
		return new Card(service.readCard(user, id));
	}

	@PostMapping("/{id}/decision")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void decide(CurrentUser user, @PathVariable UUID id, @RequestBody @Valid Verdict body) {
		service.decide(user, id, body.decision(), body.reason());
		service.cleanup(id);
	}
}
