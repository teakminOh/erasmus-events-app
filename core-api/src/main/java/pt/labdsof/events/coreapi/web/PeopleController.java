package pt.labdsof.events.coreapi.web;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.service.PeopleService;

/** Students who arrived around the same time, and profile photos (F26). */
@RestController
@Profile("postgres")
@RequestMapping("/api/v1")
class PeopleController {

	private final PeopleService people;

	PeopleController(PeopleService people) {
		this.people = people;
	}

	record People(List<Person> items) {
		People {
			items = List.copyOf(items);
		}
	}

	/** Empty until the student turns on {@code discoverable} with {@code PATCH /me}. */
	@GetMapping("/me/people")
	People around(CurrentUser user) {
		return new People(people.around(user.id()));
	}

	@GetMapping(path = "/people/{id}/photo", produces = MediaType.IMAGE_JPEG_VALUE)
	byte[] photo(CurrentUser user, @PathVariable UUID id) {
		return people.photo(user, id);
	}

	@PutMapping(path = "/me/photo", consumes = MediaType.IMAGE_JPEG_VALUE)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void save(CurrentUser user, InputStream body) throws IOException {
		// Never reads more than one byte over the limit, whatever the client sends.
		people.savePhoto(user, body.readNBytes(PeopleService.MAX_PHOTO_BYTES + 1));
	}

	@DeleteMapping("/me/photo")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(CurrentUser user) {
		people.deletePhoto(user.id());
	}
}
