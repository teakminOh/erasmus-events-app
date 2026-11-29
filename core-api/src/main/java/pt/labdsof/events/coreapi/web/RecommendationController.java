package pt.labdsof.events.coreapi.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;

@RestController
@Profile("postgres")
class RecommendationController {
	private final JdbcClient jdbc;

	RecommendationController(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	record Pick(UUID eventId, String title, Instant startsAt, String reason, boolean fallback) { }
	record Picks(List<Pick> items) {
		Picks {
			items = List.copyOf(items);
		}
	}

	@GetMapping("/api/v1/me/surprise-me")
	Picks read(CurrentUser user) {
		// Recheck visibility at read time: a saved pick may since have been hidden or cancelled.
		return new Picks(jdbc.sql("""
				select e.id, e.title, e.starts_at, r.reason, r.fallback
				from ai.recommendations r join core.v_active_events e on e.id = r.event_id
				join core.users u on u.id = r.student_id
				where r.student_id = ? and u.status = 'ACTIVE' and e.starts_at > now()
				and (e.starts_at at time zone 'Europe/Lisbon')::date <= u.departure_date
				and not exists (select from core.hidden_events h where h.user_id = u.id and h.event_id = e.id)
				order by r.created_at desc, e.starts_at, e.id limit 5
				""").param(user.id()).query((rs, row) -> new Pick(rs.getObject("id", UUID.class), rs.getString("title"),
						rs.getTimestamp("starts_at").toInstant(), rs.getString("reason"), rs.getBoolean("fallback"))).list());
	}
}
