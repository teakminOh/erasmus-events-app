package pt.labdsof.events.coreapi;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.client.RestClient;

import pt.labdsof.events.coreapi.service.AuthService;

import static org.assertj.core.api.Assertions.assertThat;

/** F19 (#39): the "For you" feed against the real schema. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "RUN_POSTGRES_TESTS", matches = "true")
class ForYouApiTest {
	@Autowired JdbcClient db;
	@Autowired PasswordEncoder encoder;
	@Autowired AuthService auth;
	@LocalServerPort int port;

	private record Actor(UUID id, String token) { }

	private Actor student() {
		UUID id = UUID.randomUUID();
		String email = id + "@example.invalid";
		LocalDate today = LocalDate.now();
		db.sql("""
				insert into core.users (id, name, school_email, password_hash, role, status, arrival_date, departure_date)
				values (?, 'Synthetic student', ?, ?, 'STUDENT', 'ACTIVE', ?, ?)
				""").params(id, email, encoder.encode("synthetic-password"), today.minusDays(10), today.plusDays(60))
				.update();
		return new Actor(id, auth.login(email, "synthetic-password", false, null).token());
	}

	private Actor friend(Actor of, String name) {
		Actor friend = student();
		db.sql("update core.users set name = ? where id = ?").params(name, friend.id()).update();
		db.sql("insert into core.friendships (requester_id, addressee_id, status) values (?, ?, 'ACCEPTED')")
				.params(friend.id(), of.id()).update();
		return friend;
	}

	/** The CI database has the migrations but not the demo data, so the test makes its own categories. */
	private UUID category(String name) {
		UUID id = UUID.randomUUID();
		db.sql("insert into core.categories (id, name, approved) values (?, ?, true)").params(id, name + " " + id)
				.update();
		return id;
	}

	private String name(UUID category) {
		return db.sql("select name from core.categories where id = ?").param(category).query(String.class).single();
	}

	private UUID event(Actor organiser, UUID category, int inDays, String status) {
		UUID id = UUID.randomUUID();
		Instant start = Instant.now().plus(inDays, ChronoUnit.DAYS);
		db.sql("""
				insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status)
				values (?, ?, ?, 'Synthetic place', 'For you fixture', ?, ?, 0, ?)
				""").params(id, organiser.id(), category, java.sql.Timestamp.from(start),
						java.sql.Timestamp.from(start.plus(2, ChronoUnit.HOURS)), status).update();
		return id;
	}

	private void going(Actor student, UUID event) {
		db.sql("insert into core.subscriptions (event_id, user_id) values (?, ?)").params(event, student.id()).update();
	}

	private RestClient.RequestBodySpec call(Actor who, HttpMethod method, String path) {
		return RestClient.create("http://localhost:" + port + "/api/v1").method(method).uri(path)
				.headers(h -> h.setBearerAuth(who.token())).contentType(MediaType.APPLICATION_JSON);
	}

	@SuppressWarnings("unchecked")
	private List<Map<String, Object>> forYou(Actor who) {
		return (List<Map<String, Object>>) call(who, HttpMethod.GET, "/me/for-you").retrieve().body(Map.class).get("items");
	}

	private static List<String> ids(List<Map<String, Object>> items) {
		return items.stream().map(item -> (String) item.get("eventId")).toList();
	}

	private static Map<String, Object> item(List<Map<String, Object>> items, UUID event) {
		return items.stream().filter(item -> event.toString().equals(item.get("eventId"))).findFirst().orElseThrow();
	}

	@Test
	void rankedByInterestsThenHistoryThenGoingWithAReasonAndNothingHidden() {
		Actor me = student();
		Actor host = student();
		Actor ana = student();
		Actor ben = student();
		UUID liked = category("Trips");
		UUID history = category("Sports");
		UUID other = category("Culture");
		db.sql("insert into core.student_interests (user_id, category_id) values (?, ?)").params(me.id(), liked).update();

		UUID likedLater = event(host, liked, 10, "PUBLISHED");
		UUID likedSoon = event(host, liked, 5, "PUBLISHED");
		UUID sameHistory = event(host, history, 7, "PUBLISHED");
		UUID popular = event(host, other, 8, "PUBLISHED");
		going(ana, popular);
		going(ben, popular);
		// I already went to a Sports event: it counts only once personalisation is on (rule 15).
		UUID joined = event(host, history, 3, "PUBLISHED");
		going(me, joined);

		// AC2: never recommended.
		UUID afterDeparture = event(host, liked, 90, "PUBLISHED");
		UUID cancelled = event(host, liked, 6, "CANCELLED");
		UUID hidden = event(host, liked, 6, "PUBLISHED");
		db.sql("insert into core.hidden_events (user_id, event_id) values (?, ?)").params(me.id(), hidden).update();
		UUID reported = event(host, liked, 6, "PUBLISHED");
		db.sql("insert into core.reports (id, reporter_id, event_id, reason) values (?, ?, ?, 'FAKE')")
				.params(UUID.randomUUID(), ana.id(), reported).update();
		UUID mine = event(me, liked, 6, "PUBLISHED");
		UUID waiting = event(host, liked, 6, "PUBLISHED");
		db.sql("insert into core.waitlist (event_id, user_id) values (?, ?)").params(waiting, me.id()).update();

		// AC1 and AC3: personalisation is off by default, so only interests and popularity count.
		List<Map<String, Object>> off = forYou(me);
		List<String> order = ids(off);
		assertThat(off).hasSizeLessThanOrEqualTo(20);
		assertThat(order).startsWith(likedSoon.toString(), likedLater.toString())
				.contains(popular.toString())
				.doesNotContain(afterDeparture.toString(), cancelled.toString(), hidden.toString(), reported.toString(),
						mine.toString(), waiting.toString(), joined.toString());
		assertThat(item(off, likedSoon)).containsEntry("reason", "Because you like " + name(liked))
				.containsEntry("categoryName", name(liked)).containsEntry("going", 0);
		assertThat(item(off, popular)).containsEntry("reason", "2 students are going").containsEntry("going", 2);
		if (order.contains(sameHistory.toString())) {
			assertThat(order.indexOf(popular.toString())).isLessThan(order.indexOf(sameHistory.toString()));
		}

		// Rule 15: with personalisation on, the categories I joined come right after my interests.
		Map<?, ?> profile = call(me, HttpMethod.PATCH, "/me").body(Map.of("personalisationEnabled", true))
				.retrieve().body(Map.class);
		assertThat(profile.get("personalisationEnabled")).isEqualTo(true);
		List<Map<String, Object>> on = forYou(me);
		assertThat(ids(on)).startsWith(likedSoon.toString(), likedLater.toString(), sameHistory.toString());
		assertThat(item(on, sameHistory)).containsEntry("reason",
				"Because you joined a " + name(history) + " event before");
		assertThat(call(me, HttpMethod.GET, "/me").retrieve().body(Map.class).get("personalisationEnabled"))
				.isEqualTo(true);
	}

	@Test
	void eventsFriendsGoToComeRightAfterMyInterests() {
		Actor me = student();
		Actor host = student();
		Actor ana = friend(me, "Ana Silva");
		Actor ben = friend(me, "Ben Jones");
		UUID liked = category("Trips");
		UUID other = category("Culture");
		db.sql("insert into core.student_interests (user_id, category_id) values (?, ?)").params(me.id(), liked).update();

		UUID popular = event(host, other, 4, "PUBLISHED");
		for (int i = 0; i < 3; i++) {
			going(student(), popular);
		}
		UUID oneFriend = event(host, other, 5, "PUBLISHED");
		going(ana, oneFriend);
		UUID twoFriends = event(host, other, 9, "PUBLISHED");
		going(ana, twoFriends);
		going(ben, twoFriends);
		// The host of a plan is there without being on the list of who's going.
		UUID friendsPlan = event(ben, other, 6, "PUBLISHED");
		db.sql("update core.events set kind = 'PLAN' where id = ?").param(friendsPlan).update();
		UUID likedOnly = event(host, liked, 5, "PUBLISHED");
		UUID likedWithFriend = event(host, liked, 10, "PUBLISHED");
		going(ben, likedWithFriend);

		// Personalisation is off: it is about my own history (rule 15), not about my friends.
		List<Map<String, Object>> items = forYou(me);
		assertThat(ids(items)).startsWith(likedWithFriend.toString(), likedOnly.toString(), twoFriends.toString(),
				oneFriend.toString(), friendsPlan.toString());
		assertThat(item(items, likedWithFriend)).containsEntry("reason",
				"Because you like " + name(liked) + ", and Ben is going");
		assertThat(item(items, twoFriends)).containsEntry("reason", "Ana and Ben are going");
		assertThat(item(items, friendsPlan)).containsEntry("reason", "Ben is going").containsEntry("going", 0);

		for (String name : List.of("Cleo Roy", "Dora Lund")) {
			going(friend(me, name), twoFriends);
		}
		assertThat(item(forYou(me), twoFriends)).containsEntry("reason", "Ana, Ben and 2 more friends are going");
	}
}
