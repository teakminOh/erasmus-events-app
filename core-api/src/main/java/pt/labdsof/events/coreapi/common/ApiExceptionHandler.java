package pt.labdsof.events.coreapi.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Turns every error into the API's one error shape. */
@RestControllerAdvice
public class ApiExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler(ApiException.class)
	ResponseEntity<ApiError> handleApi(ApiException ex) {
		return ResponseEntity.status(ex.status()).body(new ApiError(ex.code(), ex.getMessage()));
	}

	@ExceptionHandler({ MethodArgumentNotValidException.class, HandlerMethodValidationException.class,
			HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class })
	ResponseEntity<ApiError> handleInvalidInput(Exception ex) {
		return ResponseEntity.badRequest().body(new ApiError("INVALID_INPUT", "The request is not valid"));
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ApiError> handleUnexpected(Exception ex) {
		// Spring MVC's own errors (unknown path, wrong method, ...) keep their status code.
		if (ex instanceof ErrorResponse error) {
			HttpStatus status = HttpStatus.valueOf(error.getStatusCode().value());
			return ResponseEntity.status(status).body(new ApiError(status.name(), status.getReasonPhrase()));
		}
		// Database and conversion exception messages can contain request values.
		StackTraceElement[] frames = ex.getStackTrace();
		log.error("Unexpected {} at {}", ex.getClass().getName(), frames.length == 0 ? "unknown" : frames[0]);
		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
			.body(new ApiError("INTERNAL_ERROR", "Something went wrong"));
	}

}
