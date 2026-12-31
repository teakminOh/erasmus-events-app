package pt.labdsof.events.coreapi.config;

import java.util.List;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import pt.labdsof.events.coreapi.domain.CurrentUser;

@Configuration
class ApiDocumentation {
	@Bean
	OpenAPI contract() {
		SpringDocUtils.getConfig().addRequestWrapperToIgnore(CurrentUser.class);
		Components components = new Components()
				.addSecuritySchemes("bearerAuth", new SecurityScheme().type(SecurityScheme.Type.HTTP)
						.scheme("bearer").bearerFormat("JWT"))
				.addSchemas("ApiError", new ObjectSchema().addProperty("code", new StringSchema())
						.addProperty("message", new StringSchema()).required(List.of("code", "message")));
		return new OpenAPI().components(components).addSecurityItem(new SecurityRequirement().addList("bearerAuth"))
				.info(new Info().title("Erasmus Events Core API").version("v1")
						.description("Sign in to obtain a JWT. Dates use ISO 8601. Error responses contain a stable code and message."));
	}

	@Bean
	OpenApiCustomizer errorsAndPublicRoutes() {
		return spec -> {
			spec.getPaths().forEach((path, item) -> item.readOperations().forEach(op -> {
				if (path.startsWith("/api/v1/auth/")) {
					op.setSecurity(List.of());
				} else {
					error(op, "401", "UNAUTHORIZED: sign in with a valid bearer token.");
					error(op, "403", "FORBIDDEN: insufficient permissions.");
				}
				if (path.contains("{id}")) {
					error(op, "404", "NOT_FOUND: the resource is unavailable.");
				}
			}));
			// Some routes only exist in the PostgreSQL profile.
			spec.getPaths().forEach((path, item) -> {
				switch (path) {
					case "/api/v1/auth/signup" -> {
						error(item.getPost(), "400", "INVALID_INPUT or UNSUPPORTED_EMAIL_DOMAIN.");
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: wait before signing up.");
						error(item.getPost(), "503", "EMAIL_UNAVAILABLE: retry later.");
					}
					case "/api/v1/auth/resend-verification" -> {
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: wait before asking for another link.");
						error(item.getPost(), "503", "EMAIL_UNAVAILABLE: retry later.");
					}
					case "/api/v1/auth/verify-email" -> error(item.getPost(), "400", "INVALID_VERIFICATION_TOKEN or INVALID_INPUT.");
					case "/api/v1/auth/login" -> {
						error(item.getPost(), "401", "INVALID_CREDENTIALS.");
						error(item.getPost(), "403", "ACCOUNT_NOT_ACTIVE (email not confirmed) or ACCOUNT_SUSPENDED.");
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: wait a few minutes.");
					}
					case "/api/v1/auth/forgot-password" -> {
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: wait before asking for another link.");
						error(item.getPost(), "503", "EMAIL_UNAVAILABLE: retry later.");
					}
					case "/api/v1/auth/reset-password" -> error(item.getPost(), "400", "INVALID_RESET_TOKEN or INVALID_INPUT.");
					case "/api/v1/me" -> error(item.getPatch(), "400", "INVALID_MOBILITY_DATES, INVALID_INTERESTS or INVALID_INPUT.");
					case "/api/v1/events" -> {
						error(item.getGet(), "400", "INVALID_CURSOR or INVALID_INPUT.");
						error(item.getPost(), "400", "INVALID_EVENT or INVALID_INPUT.");
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: too many events today.");
					}
					case "/api/v1/events/{id}/subscription" -> error(item.getPut(), "409", "ALREADY_SUBSCRIBED or EVENT_NOT_OPEN.");
					case "/api/v1/events/{id}" -> {
						error(item.getPatch(), "409", "EVENT_NOT_EDITABLE.");
						error(item.getPatch(), "429", "TOO_MANY_ATTEMPTS: its time or place changed too often today.");
					}
					case "/api/v1/events/{id}/cancel" -> error(item.getPost(), "409", "EVENT_NOT_EDITABLE.");
					case "/api/v1/categories" -> {
						error(item.getPost(), "409", "CATEGORY_EXISTS.");
						error(item.getPost(), "429", "TOO_MANY_ATTEMPTS: too many suggestions today.");
					}
					default -> { }
				}
			});
		};
	}

	private static void error(Operation op, String status, String description) {
		op.getResponses().addApiResponse(status, new ApiResponse().description(description).content(new Content()
				.addMediaType("application/json", new io.swagger.v3.oas.models.media.MediaType()
						.schema(new Schema<>().$ref("#/components/schemas/ApiError")))));
	}
}
