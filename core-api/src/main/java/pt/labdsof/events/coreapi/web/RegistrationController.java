package pt.labdsof.events.coreapi.web;

import io.swagger.v3.oas.annotations.Parameter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.service.PasswordResetService;
import pt.labdsof.events.coreapi.service.RegistrationService;

@RestController
@Profile("postgres")
@RequestMapping("/api/v1/auth")
class RegistrationController {
	private final RegistrationService registration;
	private final PasswordResetService passwords;

	RegistrationController(RegistrationService registration, PasswordResetService passwords) {
		this.registration = registration;
		this.passwords = passwords;
	}

	record Signup(@NotBlank @Size(max = 100) String name, @NotBlank @Email @Size(max = 254) String email,
			@NotBlank @Size(min = 8, max = 72) String password) { }
	record Address(@NotBlank @Email @Size(max = 254) String email) { }
	record Verification(@NotBlank @Size(max = 128) String token) { }
	record NewPassword(@NotBlank @Size(max = 128) String token, @NotBlank @Size(min = 8, max = 72) String password) { }
	record Result(String status) { }

	@PostMapping("/signup")
	@ResponseStatus(HttpStatus.ACCEPTED)
	Result signup(@Valid @RequestBody Signup request, @Parameter(hidden = true) HttpServletRequest call) {
		registration.signup(request.name(), request.email(), request.password(), ClientAddress.of(call));
		return new Result("CHECK_EMAIL");
	}

	@PostMapping("/resend-verification")
	@ResponseStatus(HttpStatus.ACCEPTED)
	Result resend(@Valid @RequestBody Address request, @Parameter(hidden = true) HttpServletRequest call) {
		registration.resend(request.email(), ClientAddress.of(call));
		return new Result("CHECK_EMAIL");
	}

	@PostMapping("/verify-email")
	Result verify(@Valid @RequestBody Verification request) {
		registration.verify(request.token());
		return new Result("VERIFIED");
	}

	/** The same answer whether or not there is an account (AC5). */
	@PostMapping("/forgot-password")
	@ResponseStatus(HttpStatus.ACCEPTED)
	Result forgot(@Valid @RequestBody Address request, @Parameter(hidden = true) HttpServletRequest call) {
		passwords.request(request.email(), ClientAddress.of(call));
		return new Result("CHECK_EMAIL");
	}

	@PostMapping("/reset-password")
	Result reset(@Valid @RequestBody NewPassword request) {
		passwords.reset(request.token(), request.password());
		return new Result("PASSWORD_CHANGED");
	}
}
