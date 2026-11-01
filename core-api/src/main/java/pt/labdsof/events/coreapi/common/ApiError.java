package pt.labdsof.events.coreapi.common;

/** The one error shape of the API: {@code { "code": "...", "message": "..." }} (07-technical-design.md). */
public record ApiError(String code, String message) {
}
