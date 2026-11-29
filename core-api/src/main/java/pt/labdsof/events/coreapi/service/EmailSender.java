package pt.labdsof.events.coreapi.service;

/** Delivery boundary. Verification tokens are credentials and must never be logged. */
public interface EmailSender {
	void sendVerification(String recipient, String token);
}
