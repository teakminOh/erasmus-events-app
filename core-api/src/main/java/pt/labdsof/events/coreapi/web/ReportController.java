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
import pt.labdsof.events.coreapi.service.ReportService;
import pt.labdsof.events.coreapi.service.ReportService.Created;
import pt.labdsof.events.coreapi.service.ReportService.Decision;
import pt.labdsof.events.coreapi.service.ReportService.Reason;
import pt.labdsof.events.coreapi.service.ReportService.Report;

/** Reports and moderation (F7), as in the API outline of 07-technical-design.md. */
@RestController
@Profile("postgres")
@RequestMapping("/api/v1/reports")
class ReportController {

	private final ReportService service;

	ReportController(ReportService service) {
		this.service = service;
	}

	/** Either {@code eventId} or {@code userId}. */
	record NewReport(UUID eventId, UUID userId, @NotNull Reason reason, @Size(max = 500) String details) { }

	record Verdict(@NotNull Decision decision) { }

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Created report(CurrentUser user, @RequestBody @Valid NewReport body) {
		return service.report(user, body.eventId(), body.userId(), body.reason(), body.details());
	}

	@GetMapping
	List<Report> open(CurrentUser user, @RequestParam(defaultValue = "OPEN") String status) {
		if (!"OPEN".equals(status)) {
			throw ApiException.invalid("INVALID_STATUS", "The queue supports OPEN reports");
		}
		return service.open(user);
	}

	@PostMapping("/{id}/decision")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void decide(CurrentUser user, @PathVariable UUID id, @RequestBody @Valid Verdict body) {
		service.decide(user, id, body.decision());
	}

}
