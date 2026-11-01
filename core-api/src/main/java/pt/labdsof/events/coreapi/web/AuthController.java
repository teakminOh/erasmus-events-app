package pt.labdsof.events.coreapi.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.service.AuthService;
import pt.labdsof.events.coreapi.store.UserStore;

/** Account endpoints (F1): {@code POST /auth/login} and {@code GET /me}. */
@RestController
@RequestMapping("/api/v1")
class AuthController {

	private final AuthService auth;
	private final UserStore users;

	AuthController(AuthService auth, UserStore users) {
		this.auth = auth;
		this.users = users;
	}

	record LoginRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 128) String password) {
	}

	record MeResponse(String id, String name, String schoolEmail, String role, String organisationName) {
	}

	@PostMapping("/auth/login")
	AuthService.Token login(@Valid @RequestBody LoginRequest request) {
		return auth.login(request.email(), request.password());
	}

	@GetMapping("/me")
	MeResponse me(CurrentUser current) {
		User user = users.findById(current.id()).orElseThrow(() -> ApiException.notFound("User"));
		return new MeResponse(user.id().toString(), user.name(), user.schoolEmail(), user.role().name(),
				user.organisationName());
	}

}
