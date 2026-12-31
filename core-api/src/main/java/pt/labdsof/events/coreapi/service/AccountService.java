package pt.labdsof.events.coreapi.service;

import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Role;

/**
 * The student's control over their personal data (#16, GDPR). Deleting the account anonymises it and deletes its
 * personal data (rule 18); clearing the history deletes what personalises recommendations (rule 17).
 */
@Service
@Profile("postgres")
public class AccountService {
	private final JdbcClient db;
	private final EventService events;
	private final IdCardStorage idCards;
	private final PasswordEncoder passwords;

	public AccountService(JdbcClient db, EventService events, IdCardStorage idCards, PasswordEncoder passwords) {
		this.db = db;
		this.events = events;
		this.idCards = idCards;
		this.passwords = passwords;
	}

	private record Account(Role role, String status, String passwordHash) { }

	/**
	 * Rule 18. Events the user organises that have not ended are cancelled, which emails their subscribers; places
	 * the user held go to the next student on each waitlist. Then the user row is anonymised and can no longer sign
	 * in, and the next request with the old token is refused ({@code AccountStatusFilter}). Doing it twice does
	 * nothing.
	 */
	@Transactional
	public void delete(UUID id) {
		Account account = db.sql("select role, status, password_hash from core.users where id = ? for update").param(id)
				.query((rs, row) -> new Account(Role.valueOf(rs.getString("role")), rs.getString("status"),
						rs.getString("password_hash")))
				.optional().orElseThrow(() -> ApiException.notFound("User"));
		if ("DELETED".equals(account.status())) {
			return;
		}
		// The demo accounts' password is published, so anyone could delete them and break the shared demo.
		if (passwords.matches(DemoData.DEMO_PASSWORD, account.passwordHash())) {
			throw ApiException.forbidden("DEMO_ACCOUNT", "The shared demo accounts can't be deleted.");
		}
		CurrentUser user = new CurrentUser(id, account.role());

		// A pending organiser request still has its ID card image: delete it first, so no copy is left.
		for (UUID request : db.sql("select id from core.verification_requests where user_id = ? and status = 'PENDING'")
				.param(id).query(UUID.class).list()) {
			idCards.delete(request);
			db.sql("delete from core.verification_requests where id = ?").param(request).update();
		}
		List<UUID> organised = db.sql("""
				select id from core.events where organiser_id = ? and status = 'PUBLISHED' and ends_at > now() order by id
				""").param(id).query(UUID.class).list();
		organised.forEach(event -> events.cancel(user, event));
		List<UUID> going = db.sql("""
				select s.event_id from core.subscriptions s join core.events e on e.id = s.event_id
				where s.user_id = ? and e.status = 'PUBLISHED' and e.ends_at > now() order by s.event_id
				""").param(id).query(UUID.class).list();
		going.forEach(event -> events.unsubscribe(user, event));

		for (String table : List.of("core.subscriptions", "core.waitlist", "core.hidden_events", "core.student_interests",
				"core.student_profiles", "core.student_prompts", "core.email_verification_tokens",
				"core.password_reset_tokens")) {
			db.sql("delete from " + table + " where user_id = ?").param(id).update();
		}
		db.sql("delete from core.friendships where ? in (requester_id, addressee_id)").param(id).update();
		db.sql("delete from core.event_invites where ? in (from_id, to_id)").param(id).update();
		db.sql("delete from core.messages where sender_id = :id or recipient_id = :id").param("id", id).update();
		db.sql("delete from ai.recommendations where student_id = ?").param(id).update();
		db.sql("delete from ai.expiry_reminders where user_id = ?").param(id).update();
		// The password hash is replaced by a value no password matches.
		db.sql("""
				update core.users set status = 'DELETED', name = 'Deleted user',
					school_email = 'deleted-' || id || '@deleted.invalid', password_hash = '!deleted',
					organisation_name = null, arrival_date = null, departure_date = null, personalisation_enabled = false
				where id = ?
				""").param(id).update();
	}

	/**
	 * Rule 19: deletes the account as in rule 18, only if it is due and its owner was reminded. This is checked here
	 * again, with the row locked: the student may have changed their dates since the nightly job looked.
	 */
	@Transactional
	public void expire(UUID id) {
		String status = db.sql("select status from core.users where id = ? for update").param(id).query(String.class)
				.optional().orElseThrow(() -> ApiException.notFound("User"));
		if ("DELETED".equals(status)) {
			return;
		}
		if (!db.sql("select exists(select from ai.v_expired_accounts where user_id = ?)").param(id).query(Boolean.class)
				.single()) {
			throw ApiException.conflict("NOT_EXPIRED", "This account has not expired");
		}
		delete(id);
	}

	/**
	 * Rule 17: forgets what "For you" and "Surprise me" learn from. Hidden events and the stored "Surprise me" picks
	 * are deleted, and so are subscriptions to events that have ended. Events still to come stay joined, because
	 * that is a plan, not history.
	 */
	@Transactional
	public void clearHistory(UUID id) {
		db.sql("delete from core.hidden_events where user_id = ?").param(id).update();
		db.sql("delete from ai.recommendations where student_id = ?").param(id).update();
		db.sql("""
				delete from core.subscriptions s using core.events e
				where e.id = s.event_id and s.user_id = ? and (e.ends_at <= now() or e.status <> 'PUBLISHED')
				""").param(id).update();
	}
}
