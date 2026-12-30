package pt.labdsof.events.coreapi.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.store.FriendSql;

@RestController
@Profile("postgres")
class RecommendationController {
	/**
	 * Business rules 11 and 14: what can be recommended to the student {@code u}, for an event {@code e} of
	 * {@code core.v_active_events} (published, not ended, no open report).
	 */
	private static final String RECOMMENDABLE = """
			u.status = 'ACTIVE' and e.starts_at > now()
			and (e.starts_at at time zone 'Europe/Lisbon')::date <= u.departure_date
			and not exists (select from core.hidden_events h where h.user_id = u.id and h.event_id = e.id)
			""";
	static final int FOR_YOU_SIZE = 20;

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
				where r.student_id = ? and""" + " " + RECOMMENDABLE + """
				order by r.created_at desc, e.starts_at, e.id limit 5
				""").param(user.id()).query((rs, row) -> new Pick(rs.getObject("id", UUID.class), rs.getString("title"),
						rs.getTimestamp("starts_at").toInstant(), rs.getString("reason"), rs.getBoolean("fallback"))).list());
	}

	record Suggestion(UUID eventId, String title, Instant startsAt, String categoryName, String reason, int going) { }
	record Suggestions(List<Suggestion> items) {
		Suggestions {
			items = List.copyOf(items);
		}
	}

	/**
	 * F19: up to 20 events the student is not already going to or waiting for, ranked by their chosen interests, then
	 * the friends going (F9), then (only with personalisation on, rule 15) the categories they joined before, then the
	 * number going, then the soonest. A friend's own plan counts too: they are there without taking a place. A plain
	 * query: the AI is never called.
	 */
	@GetMapping("/api/v1/me/for-you")
	Suggestions forYou(CurrentUser user) {
		return new Suggestions(jdbc.sql("with friends as (" + FriendSql.MY_FRIENDS + """
				), ranked as (select e.id, e.title, e.starts_at, e.category_name,
					exists (select from core.student_interests i
						where i.user_id = u.id and i.category_id = e.category_id) as liked,
					case when u.personalisation_enabled then (select count(*) from core.subscriptions s
						join core.events past on past.id = s.event_id
						where s.user_id = u.id and past.category_id = e.category_id) else 0 end as joined,
					array(select f.name from friends f where (ev.kind = 'PLAN' and ev.organiser_id = f.id)
						or exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = f.id)
						order by f.name, f.id) as friends,
					(select count(*) from core.subscriptions s where s.event_id = e.id) as going
				from core.v_active_events e join core.events ev on ev.id = e.id
				join core.users u on u.id = :me
				where ev.organiser_id <> u.id
				and not exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = u.id)
				and not exists (select from core.waitlist w where w.event_id = e.id and w.user_id = u.id)
				and""" + " " + RECOMMENDABLE + """
				) select * from ranked
				order by liked desc, cardinality(friends) desc, joined desc, going desc, starts_at, id
				limit :size
				""").param("me", user.id()).param("size", FOR_YOU_SIZE).query((rs, row) -> {
					String category = rs.getString("category_name");
					int going = rs.getInt("going");
					return new Suggestion(rs.getObject("id", UUID.class), rs.getString("title"),
							rs.getTimestamp("starts_at").toInstant(), category,
							reason(rs.getBoolean("liked"), List.of((String[]) rs.getArray("friends").getArray()),
									rs.getInt("joined"), category, going), going);
				}).list());
	}

	/** Rule 12: every "For you" event says why it is there. */
	static String reason(boolean liked, List<String> friends, int joined, String category, int going) {
		if (liked) {
			return "Because you like " + category + (friends.isEmpty() ? "" : ", and " + areGoing(friends));
		}
		if (!friends.isEmpty()) {
			return areGoing(friends);
		}
		if (joined > 0) {
			return joined == 1 ? "Because you joined a " + category + " event before"
					: "Because you often join " + category + " events";
		}
		if (going > 0) {
			return going == 1 ? "1 student is going" : going + " students are going";
		}
		return "Coming up soon";
	}

	/** "Ana is going", "Ana and Ben are going", "Ana, Ben and 2 more friends are going". The website has the same. */
	private static String areGoing(List<String> friends) {
		String first = Person.firstName(friends.get(0));
		if (friends.size() == 1) {
			return first + " is going";
		}
		String second = Person.firstName(friends.get(1));
		int more = friends.size() - 2;
		return more == 0 ? first + " and " + second + " are going"
				: first + ", " + second + " and " + more + (more == 1 ? " more friend" : " more friends") + " are going";
	}
}
