package pt.labdsof.events.coreapi.service;

/** Delivery boundary. The tokens are credentials and must never be logged. */
public interface EmailSender {
	void sendVerification(String recipient, String token);

	void sendPasswordReset(String recipient, String token);

	/** Throws {@code 503 EMAIL_UNAVAILABLE} if no email can be sent at all, whoever it is for. */
	void requireAvailable();
}
