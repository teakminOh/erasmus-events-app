package pt.labdsof.events.coreapi.service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Prompt;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.store.PromptSql;

/**
 * Reports and moderation (F7, rule 8). Any signed-in user reports an event (official or a plan) or a user; a
 * moderator dismisses the report, removes the event or suspends the user. An event with an open report leaves
 * core.v_active_events, so it isn't recommended or mentioned by the assistant (rule 11).
 */
@Service
@Profile("postgres")
public class ReportService {

	private final JdbcClient db;

	public ReportService(JdbcClient db) {
		this.db = db;
	}

	public enum Reason { FAKE, SPAM, OFFENSIVE, OTHER }

	public enum Decision { DISMISS, REMOVE_EVENT, SUSPEND_USER }

	/** What the reporter gets back: no details about the target or other reports. */
	public record Created(UUID id, String status) { }

	/**
	 * A row of the moderator queue. The reporter's identity is left out: moderators decide on the content
	 * (09-security-privacy.md, Reports). {@code openReports} counts every open report on the same target.
	 * {@code prompts} are what the reported person says about themselves (rule 27).
	 */
	public record Report(UUID id, UUID eventId, String eventTitle, String eventStatus, UUID userId, String userName,
			String reason, String details, OffsetDateTime createdAt, int openReports, List<Prompt> prompts) {
		public Report {
			prompts = List.copyOf(prompts);
		}
	}

	private record Target(UUID eventId, UUID userId) { }

	/** Reports an event or a user, never both. A second open report of the same target by the same user is a 409. */
	public Created report(CurrentUser reporter, UUID eventId, UUID userId, Reason reason, String details) {
		if ((eventId == null) == (userId == null)) {
			throw ApiException.invalid("INVALID_REPORT", "Report either an event or a user");
		}
		if (eventId != null) {
			UUID organiser = db.sql("select organiser_id from core.events where id = ? and status <> 'REMOVED'")
					.param(eventId).query(UUID.class).optional().orElseThrow(() -> ApiException.notFound("Event"));
			if (organiser.equals(reporter.id())) {
				throw ApiException.invalid("CANNOT_REPORT_OWN", "You can't report your own event");
			}
		} else {
			if (userId.equals(reporter.id())) {
				throw ApiException.invalid("CANNOT_REPORT_OWN", "You can't report yourself");
			}
			if (!db.sql("select exists(select 1 from core.users where id = ?)").param(userId).query(Boolean.class).single()) {
				throw ApiException.notFound("User");
			}
		}
		String text = details == null || details.isBlank() ? null : details.trim();
		UUID id = db.sql("""
				insert into core.reports (id, reporter_id, event_id, user_id, reason, details)
				values (?, ?, cast(? as uuid), cast(? as uuid), ?, cast(? as text)) on conflict do nothing returning id
				""").param(UUID.randomUUID()).param(reporter.id()).param(eventId).param(userId).param(reason.name())
				.param(text).query(UUID.class).optional()
				.orElseThrow(() -> ApiException.conflict("ALREADY_REPORTED", "You have already reported this"));
		return new Created(id, "OPEN");
	}

	/** The moderator queue: open reports, oldest first. */
	public List<Report> open(CurrentUser moderator) {
		requireModerator(moderator);
		return db.sql("""
				select r.id, r.event_id, e.title as event_title, e.status as event_status, r.user_id,
					u.name as user_name, r.reason, r.details, r.created_at,
					(select count(*) from core.reports o where o.status = 'OPEN'
						and (o.event_id = r.event_id or o.user_id = r.user_id)) as open_reports,
				""" + PromptSql.of("r.user_id") + """
				 from core.reports r
				left join core.events e on e.id = r.event_id
				left join core.users u on u.id = r.user_id
				where r.status = 'OPEN' order by r.created_at, r.id
				""").query((rs, row) -> new Report(rs.getObject("id", UUID.class), rs.getObject("event_id", UUID.class),
						rs.getString("event_title"), rs.getString("event_status"), rs.getObject("user_id", UUID.class),
						rs.getString("user_name"), rs.getString("reason"), rs.getString("details"),
						rs.getObject("created_at", OffsetDateTime.class), rs.getInt("open_reports"), PromptSql.read(rs))).list();
	}

	/**
	 * Decides a report and every other open report on the same target, so a dismissed event doesn't stay out of the
	 * recommendations because of a second report. The target's row is locked first, so two moderators deciding
	 * reports on the same target run one after the other.
	 */
	@Transactional
	public void decide(CurrentUser moderator, UUID reportId, Decision decision) {
		requireModerator(moderator);
		Target target = db.sql("select event_id, user_id from core.reports where id = ?").param(reportId)
				.query(Target.class).optional().orElseThrow(() -> ApiException.notFound("Report"));
		if (moderator.id().equals(target.userId())) {
			throw ApiException.forbidden("FORBIDDEN", "Another moderator must decide a report about you");
		}
		if (decision == Decision.REMOVE_EVENT && target.eventId() == null
				|| decision == Decision.SUSPEND_USER && target.userId() == null) {
			throw ApiException.invalid("INVALID_DECISION", "This decision doesn't fit what was reported");
		}
		if (target.eventId() != null) {
			db.sql("select id from core.events where id = ? for update").param(target.eventId()).query(UUID.class).single();
		} else {
			db.sql("select id from core.users where id = ? for update").param(target.userId()).query(UUID.class).single();
		}
		String status = db.sql("select status from core.reports where id = ?").param(reportId).query(String.class).single();
		if (!"OPEN".equals(status)) {
			throw ApiException.conflict("REPORT_DECIDED", "This report has already been decided");
		}
		if (decision == Decision.REMOVE_EVENT) {
			db.sql("update core.events set status = 'REMOVED' where id = ?").param(target.eventId()).update();
		} else if (decision == Decision.SUSPEND_USER && db.sql("""
				update core.users set status = 'SUSPENDED' where id = ? and role <> 'MODERATOR' and status <> 'DELETED'
				""").param(target.userId()).update() != 1) {
			throw ApiException.conflict("CANNOT_SUSPEND", "Moderators and deleted accounts can't be suspended");
		}
		db.sql("""
				update core.reports set status = :status, reviewer_id = :moderator, decided_at = now()
				where status = 'OPEN' and (event_id = cast(:event as uuid) or user_id = cast(:user as uuid))
				""").param("status", decision == Decision.DISMISS ? "DISMISSED" : "ACTIONED")
				.param("moderator", moderator.id()).param("event", target.eventId()).param("user", target.userId())
				.update();
	}

	/**
	 * The published demo moderator's password is public, so it can't remove events or suspend people on the hosted
	 * app; the same rule as for ID cards (F2). The per-request check (AC4) already rejects inactive accounts.
	 */
	private static void requireModerator(CurrentUser user) {
		if (!user.is(Role.MODERATOR) || user.id().equals(DemoData.MODERATOR_ID)) {
			throw ApiException.forbidden("FORBIDDEN", "A moderator account is required");
		}
	}

}
