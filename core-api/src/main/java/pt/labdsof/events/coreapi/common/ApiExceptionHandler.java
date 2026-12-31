package pt.labdsof.events.coreapi.common;

import java.sql.SQLException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Turns every error into the API's one error shape. */
@RestControllerAdvice
public class ApiExceptionHandler {

	public static final ApiError BUSY = new ApiError("SERVICE_BUSY", "The app is busy right now. Try again in a moment.");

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

	/** No free database connection in time, or no database. */
	@ExceptionHandler({ DataAccessResourceFailureException.class, TransientDataAccessException.class,
			CannotCreateTransactionException.class })
	ResponseEntity<ApiError> handleBusy(Exception ex) {
		log.warn("Database unavailable: {}", ex.getClass().getName());
		return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(BUSY);
	}

	/** A value the database can't store, such as a text with a NUL character or a date in the year 300000. */
	@ExceptionHandler(DataIntegrityViolationException.class)
	ResponseEntity<ApiError> handleUnstorable(DataIntegrityViolationException ex) {
		// SQLSTATE class 22 is a bad value. Class 23, a broken constraint, is a mistake in our own checks.
		return ex.getMostSpecificCause() instanceof SQLException sql && sql.getSQLState() != null
				&& sql.getSQLState().startsWith("22") ? handleInvalidInput(ex) : handleUnexpected(ex);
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
