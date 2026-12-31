package pt.labdsof.events.coreapi.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Role;

@Service
@Profile("postgres")
@EnableScheduling
public class VerificationService {
	private final JdbcClient db;
	private final IdCardStorage storage;
	private static final String COLUMNS = """
			id, user_id, (select u.name from core.users u where u.id = verification_requests.user_id) as applicant_name,
			organisation_name, status, photo_at is not null as has_photo, rejection_reason, reviewer_id, submitted_at,
			decided_at""";

	public VerificationService(JdbcClient db, IdCardStorage storage) {
		this.db = db;
		this.storage = storage;
	}

	/** {@code hasPhoto}: the photo of the ID card has arrived. Without it there is nothing to review yet. */
	public record Request(UUID id, UUID userId, String applicantName, String organisationName, String status,
			boolean hasPhoto, String rejectionReason, UUID reviewerId, OffsetDateTime submittedAt,
			OffsetDateTime decidedAt) { }
	public record Upload(UUID id, String uploadUrl) { }
	public enum Decision { APPROVED, REJECTED }

	private void require(CurrentUser user, Role role) {
		if (!user.is(role) || user.id().equals(DemoData.MODERATOR_ID)
				|| !db.sql("select exists(select 1 from core.users where id=? and role=? and status='ACTIVE')")
				.param(user.id()).param(role.name()).query(Boolean.class).single()) {
			throw ApiException.forbidden("FORBIDDEN", "An active " + role.name() + " account is required");
		}
	}

	// Not transactional: Storage checks the upload window on its own connection while signing,
	// so the single-statement upsert must commit before the signed URL is requested.
	public Upload submit(CurrentUser user, String organisation) {
		require(user, Role.STUDENT);
		UUID id = db.sql("""
				insert into core.verification_requests (id,user_id,organisation_name,upload_until)
				values (?, ?, nullif(trim(cast(? as text)), ''), now() + interval '5 minutes')
				on conflict (user_id) where status='PENDING' do update
				set upload_until=excluded.upload_until, organisation_name=excluded.organisation_name
				where verification_requests.reviewer_id is null
				returning id
				""").param(UUID.randomUUID()).param(user.id()).param(organisation)
				.query(UUID.class).optional().orElseThrow(() -> conflict("A moderator is reviewing this request"));
		return new Upload(id, storage.upload(id));
	}

	public List<Request> mine(CurrentUser user) {
		return db.sql("select " + COLUMNS + " from core.verification_requests where user_id=? order by submitted_at desc")
				.param(user.id()).query(Request.class).list();
	}

	public List<Request> pending(CurrentUser user) {
		require(user, Role.MODERATOR);
		return db.sql("select " + COLUMNS + " from core.verification_requests where status='PENDING' order by submitted_at,id")
				.query(Request.class).list();
	}

	private Request lock(CurrentUser moderator, UUID id) {
		require(moderator, Role.MODERATOR);
		Request request = db.sql("select " + COLUMNS + " from core.verification_requests where id=? for update")
				.param(id).query(Request.class).optional().orElseThrow(() -> ApiException.notFound("Verification request"));
		if (moderator.id().equals(request.userId()) || (request.reviewerId() != null && !moderator.id().equals(request.reviewerId()))) {
			throw ApiException.forbidden("FORBIDDEN", "This request belongs to another reviewer");
		}
		return request;
	}

	@Transactional
	public String readCard(CurrentUser moderator, UUID id) {
		Request request = lock(moderator, id);
		if (!"PENDING".equals(request.status())) {
			throw conflict("This request has already been decided");
		}
		String url = storage.read(id);
		db.sql("update core.verification_requests set reviewer_id=? where id=?").param(moderator.id()).param(id).update();
		return url;
	}

	@Transactional
	public void decide(CurrentUser moderator, UUID id, Decision decision, String reason) {
		Request request = lock(moderator, id);
		if (decision == Decision.REJECTED && (reason == null || reason.isBlank())) {
			throw ApiException.invalid("REASON_REQUIRED", "Provide a reason for rejection");
		}
		if (!"PENDING".equals(request.status())) {
			if (!decision.name().equals(request.status())) {
				throw conflict("This request already has a different decision");
			}
			return;
		}
		if (decision == Decision.APPROVED) {
			if (request.reviewerId() == null) {
				throw conflict("View the uploaded ID card before approval");
			}
			if (db.sql("update core.users set role='ORGANISER', organisation_name=? where id=? and role='STUDENT' and status='ACTIVE'")
					.param(request.organisationName()).param(request.userId()).update() != 1) {
				throw conflict("The applicant is no longer an active student");
			}
		}
		db.sql("""
				update core.verification_requests set status=?, reviewer_id=?, rejection_reason=?, decided_at=now(),
				cleanup_pending=true where id=?
				""").param(decision.name()).param(moderator.id())
				.param(decision == Decision.REJECTED ? reason.trim() : null).param(id).update();
	}

	// A committed decision closes writes before Storage deletes the object. Cleanup survives an API restart.
	public void cleanup(UUID id) {
		if (db.sql("select cleanup_pending from core.verification_requests where id=?").param(id).query(Boolean.class).single()) {
			storage.delete(id);
			db.sql("update core.verification_requests set cleanup_pending=false where id=?").param(id).update();
		}
	}

	@Scheduled(fixedDelay = 60000, initialDelay = 60000)
	public void retryCleanup() {
		var pending = db.sql("select id from core.verification_requests where cleanup_pending order by decided_at");
		for (UUID id : pending.query(UUID.class).list()) {
			try {
				cleanup(id);
			} catch (ApiException ex) {
				org.slf4j.LoggerFactory.getLogger(VerificationService.class).warn("ID-card cleanup pending retry");
			}
		}
	}

	private static ApiException conflict(String message) {
		return ApiException.conflict("VERIFICATION_CONFLICT", message);
	}
}
