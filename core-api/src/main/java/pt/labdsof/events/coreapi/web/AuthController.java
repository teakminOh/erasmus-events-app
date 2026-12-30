package pt.labdsof.events.coreapi.web;

import io.swagger.v3.oas.annotations.Parameter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.StudentProfile;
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

	/** {@code remember} is optional, because an older website doesn't send it. */
	record LoginRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 128) String password,
			Boolean remember) {
	}

	@PostMapping("/auth/login")
	AuthService.Token login(@Valid @RequestBody LoginRequest request, @Parameter(hidden = true) HttpServletRequest call) {
		return auth.login(request.email(), request.password(), Boolean.TRUE.equals(request.remember()), ClientAddress.of(call));
	}

	@GetMapping("/me")
	StudentProfile me(CurrentUser current) {
		return users.profile(current.id());
	}

	@PatchMapping("/me")
	StudentProfile update(CurrentUser current, @Valid @RequestBody MobilityUpdate changes) {
		return users.updateProfile(current.id(), changes);
	}

}
