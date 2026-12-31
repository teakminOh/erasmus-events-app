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

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.service.ChatService;
import pt.labdsof.events.coreapi.service.ChatService.Chat;
import pt.labdsof.events.coreapi.service.ChatService.Message;
import pt.labdsof.events.coreapi.service.ChatService.Page;

/** Chat between friends (F28). The path {@code id} is always the other person's user id. */
@RestController
@Profile("postgres")
@RequestMapping("/api/v1/chats")
class ChatController {

	private final ChatService chats;

	ChatController(ChatService chats) {
		this.chats = chats;
	}

	record NewMessage(@NotNull UUID id, @Size(max = 1000) String text, UUID eventId) { }

	record ReadUpTo(@NotNull UUID messageId) { }

	record Chats(List<Chat> items) {
		Chats {
			items = List.copyOf(items);
		}
	}

	@GetMapping
	Chats all(CurrentUser user) {
		return new Chats(chats.chats(user.id()));
	}

	@GetMapping("/{id}/messages")
	Page messages(CurrentUser user, @PathVariable UUID id, @RequestParam(required = false) UUID before) {
		return chats.messages(user.id(), id, before);
	}

	@PostMapping("/{id}/messages")
	Message send(CurrentUser user, @PathVariable UUID id, @RequestBody @Valid NewMessage body) {
		return chats.send(user.id(), id, body.id(), body.text(), body.eventId());
	}

	@PostMapping("/{id}/read")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void read(CurrentUser user, @PathVariable UUID id, @RequestBody @Valid ReadUpTo body) {
		chats.read(user.id(), id, body.messageId());
	}
}
