package pt.labdsof.events.coreapi.web;

import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.service.FriendService;
import pt.labdsof.events.coreapi.service.FriendService.Answer;
import pt.labdsof.events.coreapi.service.FriendService.EventRef;
import pt.labdsof.events.coreapi.service.FriendService.Overview;

/** Saying hi, friends and event invites (F8, F27). A path {@code id} is always the other person's user id. */
@RestController
@Profile("postgres")
@RequestMapping("/api/v1")
class FriendController {

	private final FriendService friends;

	FriendController(FriendService friends) {
		this.friends = friends;
	}

	record Hi(@NotNull UUID userId, @Size(max = 300) String message, UUID eventId) { }

	record InviteTo(@NotNull UUID eventId) { }

	record Events(List<EventRef> items) {
		Events {
			items = List.copyOf(items);
		}
	}

	@GetMapping("/friends")
	Overview overview(CurrentUser user) {
		return friends.overview(user.id());
	}

	@GetMapping("/me/invitable-events")
	Events invitable(CurrentUser user) {
		return new Events(friends.invitable(user.id()));
	}

	@PostMapping("/friends/requests")
	Answer request(CurrentUser user, @RequestBody @Valid Hi body) {
		return friends.request(user.id(), body.userId(), body.message(), body.eventId());
	}

	@PostMapping("/friends/requests/{id}/accept")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void accept(CurrentUser user, @PathVariable UUID id) {
		friends.accept(user.id(), id);
	}

	@PostMapping("/friends/requests/{id}/decline")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void decline(CurrentUser user, @PathVariable UUID id) {
		friends.decline(user.id(), id);
	}

	@DeleteMapping("/friends/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void remove(CurrentUser user, @PathVariable UUID id) {
		friends.remove(user.id(), id);
	}

	@PostMapping("/friends/{id}/invites")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void invite(CurrentUser user, @PathVariable UUID id, @RequestBody @Valid InviteTo body) {
		friends.invite(user.id(), id, body.eventId());
	}

	@DeleteMapping("/me/invites/{id}/{eventId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void dismiss(CurrentUser user, @PathVariable UUID id, @PathVariable UUID eventId) {
		friends.dismiss(user.id(), id, eventId);
	}
}
