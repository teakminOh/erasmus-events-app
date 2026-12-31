package pt.labdsof.events.coreapi;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

/** F8 and F27 (rules 7 and 24): requests, friends, contact links and invites. */
class FriendApiTest extends StudentsApiTest {
	@Autowired PlatformTransactionManager transactions;

	@SuppressWarnings("unchecked")
	private boolean listed(Actor viewer, Actor other) {
		return ((List<Map<String, Object>>) call(viewer, HttpMethod.GET, "/me/people", null).getBody().get("items")).stream()
				.anyMatch(person -> other.id().toString().equals(person.get("id")));
	}

	@Test
	void contactLinksAreSharedOnlyWhileFriends() {
		Actor ana = student("Ana Silva", true);
		Actor ben = student("Ben Jones", true);
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("instagram", "https://www.instagram.com/ana.erasmus/?hl=en",
				"whatsapp", "+351 912-345-678"))).isEqualTo(200);
		assertThat(call(ana, HttpMethod.GET, "/me", null).getBody()).containsEntry("instagram", "ana.erasmus")
				.containsEntry("whatsapp", "+351912345678");
		call(ben, HttpMethod.PATCH, "/me", Map.of("whatsapp", "+44 (0)7700 900123"));
		assertThat(call(ben, HttpMethod.GET, "/me", null).getBody()).containsEntry("whatsapp", "+447700900123");
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("whatsapp", "912345678"))).isEqualTo(400);
		assertThat(status(ana, HttpMethod.PATCH, "/me", Map.of("instagram", "javascript:alert(1)"))).isEqualTo(400);

		assertThat(hi(ana, ben, "  Coffee?  ", null)).isEqualTo(200);
		assertThat(hi(ana, ben, "Again", null)).isEqualTo(409);
		Map<String, Object> request = list(ben, "requests").get(0);
		assertThat(request).containsEntry("firstName", "Ana").containsEntry("message", "Coffee?")
				.doesNotContainKeys("instagram", "whatsapp");
		assertThat(list(ana, "sent")).hasSize(1);
		assertThat(listed(ana, ben)).isFalse();

		// Only the person who was asked can accept.
		assertThat(answer(ana, ben, "accept")).isEqualTo(404);
		assertThat(answer(ben, ana, "accept")).isEqualTo(204);
		assertThat(list(ben, "friends").get(0)).containsEntry("instagram", "ana.erasmus")
				.containsEntry("whatsapp", "+351912345678");
		assertThat(list(ana, "friends")).hasSize(1);
		// Friends stay friends when one of them leaves the list of people.
		call(ana, HttpMethod.PATCH, "/me", Map.of("discoverable", false));
		assertThat(list(ben, "friends")).hasSize(1);

		assertThat(status(ben, HttpMethod.DELETE, "/friends/" + ana.id(), null)).isEqualTo(204);
		assertThat(list(ben, "friends")).isEmpty();
		assertThat(list(ana, "friends")).isEmpty();
		assertThat(list(ana, "sent")).isEmpty();
		call(ana, HttpMethod.PATCH, "/me", Map.of("discoverable", true));
		// Only the one who ended it sees the other again and can ask.
		assertThat(listed(ana, ben)).isFalse();
		assertThat(listed(ben, ana)).isTrue();
		assertThat(hi(ana, ben, "Please", null)).isEqualTo(409);
		assertThat(hi(ben, ana, "Sorry!", null)).isEqualTo(200);
	}

	@Test
	void aDeclinedRequestLooksSentAndCannotBeRepeated() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		// A hi needs a message or an invite.
		assertThat(hi(ana, ben, null, null)).isEqualTo(400);
		assertThat(hi(ana, ben, "  ", null)).isEqualTo(400);
		hi(ana, ben, "Hi", null);
		assertThat(answer(ben, ana, "decline")).isEqualTo(204);
		assertThat(list(ben, "requests")).isEmpty();
		assertThat(list(ana, "sent")).hasSize(1);
		assertThat(hi(ana, ben, "Hello?", null)).isEqualTo(409);
		assertThat(answer(ben, ana, "accept")).isEqualTo(404);
		assertThat(listed(ana, ben)).isFalse();
		assertThat(listed(ben, ana)).isTrue();
	}

	@Test
	void onlySomeoneYouCanSeeCanBeAskedAndAReportEndsContact() {
		Actor ana = student("Ana", true);
		Actor hidden = student("Hidden", false);
		assertThat(hi(ana, hidden, "Hi", null)).isEqualTo(404);
		assertThat(hi(hidden, ana, "Hi", null)).isEqualTo(404);
		assertThat(hi(ana, ana, "Hi", null)).isEqualTo(404);
		assertThat(hi(ana, new Actor(UUID.randomUUID(), ""), "Hi", null)).isEqualTo(404);

		Actor rude = student("Rude", true);
		hi(rude, ana, "Something rude", null);
		status(ana, HttpMethod.POST, "/reports", Map.of("userId", rude.id(), "reason", "OFFENSIVE"));
		assertThat(list(ana, "requests")).isEmpty();
		assertThat(listed(rude, ana)).isFalse();

		// Saying hi to someone who already said hi accepts them.
		Actor ben = student("Ben", true);
		hi(ben, ana, "Hi", null);
		assertThat(call(ana, HttpMethod.POST, "/friends/requests", Map.of("userId", ben.id(), "message", "Hi")).getBody())
				.containsEntry("friends", true);
		assertThat(list(ana, "friends")).hasSize(1);
	}

	private int answers(Actor me, Object... prompts) {
		return status(me, HttpMethod.PATCH, "/me", Map.of("prompts", List.of(prompts)));
	}

	private static Map<String, String> prompt(String prompt, String answer) {
		return Map.of("prompt", prompt, "answer", answer);
	}

	@Test
	@SuppressWarnings("unchecked")
	void aHiCanReplyToAnAnswerOnTheProfile() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		Map<String, String> surf = prompt("TEACH_ME", "to surf");
		assertThat(answers(ben, prompt("TEACH_ME", "  to \n surf "), prompt("FOOD", "  "), prompt("GOAL", "a B2 in Portuguese")))
				.isEqualTo(200);
		assertThat(call(ben, HttpMethod.GET, "/me", null).getBody().get("prompts"))
				.isEqualTo(List.of(surf, prompt("GOAL", "a B2 in Portuguese")));
		assertThat(answers(ben, prompt("TEACH_ME", "a"), prompt("GOAL", "b"), prompt("FOOD", "c"))).isEqualTo(400);
		assertThat(answers(ben, prompt("TEACH_ME", "a"), prompt("TEACH_ME", "b"))).isEqualTo(400);
		assertThat(answers(ben, prompt("TEACH_ME", "x".repeat(121)))).isEqualTo(400);
		assertThat(answers(ben, prompt("MY_PHONE", "a"))).isEqualTo(400);
		// Other changes keep the answers.
		call(ben, HttpMethod.PATCH, "/me", Map.of("instagram", "ben"));
		assertThat((List<Map<String, Object>>) call(ana, HttpMethod.GET, "/me/people", null).getBody().get("items"))
				.filteredOn(person -> ben.id().toString().equals(person.get("id"))).singleElement()
				.satisfies(person -> assertThat((List<?>) person.get("prompts")).hasSize(2));

		// The answer is copied from Ben's profile as it was, and is not enough without a message.
		assertThat(hi(ana, ben, null, null, "TEACH_ME")).isEqualTo(400);
		assertThat(hi(ana, ben, "I can!", null, "TEACH_ME")).isEqualTo(200);
		answers(ben, prompt("FOOD", "bacalhau"));
		assertThat(list(ben, "requests").get(0)).containsEntry("quote", surf);
		// Ana has no such answer, so nothing is quoted.
		assertThat(hi(ben, ana, "Great", null, "GOAL")).isEqualTo(200);
		assertThat((List<Map<String, Object>>) call(ben, HttpMethod.GET, "/chats/" + ana.id() + "/messages", null).getBody()
				.get("items")).extracting(message -> message.get("quote")).containsExactly(surf, null);

		assertThat(status(ben, HttpMethod.DELETE, "/me", null)).isEqualTo(204);
		assertThat(db.sql("select count(*) from core.student_prompts where user_id = ?").param(ben.id()).query(Integer.class)
				.single()).isZero();
	}

	@Test
	void requestsAreLimitedPerDay() {
		Actor ana = student("Ana", true);
		for (int i = 0; i < 19; i++) {
			db.sql("insert into core.friendships (requester_id, addressee_id) values (?, ?)")
					.params(ana.id(), student("Someone", true).id()).update();
		}
		// Being removed by a friend doesn't use up a request.
		db.sql("insert into core.friendships (requester_id, addressee_id, status) values (?, ?, 'REMOVED')")
				.params(ana.id(), student("Old friend", true).id()).update();
		assertThat(hi(ana, student("Twentieth", true), "Hi", null)).isEqualTo(200);
		assertThat(hi(ana, student("One more", true), "Hi", null)).isEqualTo(429);
	}

	@Test
	void invitesAreForYourOwnEventsAndDisappearOnceAnswered() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID plan = event(ana, "PUBLISHED");
		UUID notMine = event(student("Host", false), "PUBLISHED");
		// A refused invite sends nothing at all.
		assertThat(hi(ana, ben, "Join me", notMine)).isEqualTo(400);
		assertThat(list(ben, "requests")).isEmpty();

		assertThat(hi(ana, ben, "Join me", plan)).isEqualTo(200);
		assertThat((Map<?, ?>) list(ben, "requests").get(0).get("event")).extracting("title").isEqualTo("Hike");
		// Joining or hiding the event answers the invite; the request itself still waits.
		assertThat(status(ben, HttpMethod.PUT, "/events/" + plan + "/hidden", null)).isEqualTo(200);
		assertThat(list(ben, "requests").get(0).get("event")).isNull();
		Actor cleo = student("Cleo", true);
		assertThat(hi(ana, cleo, "Join me", plan)).isEqualTo(200);
		assertThat(hi(ana, student("Dora", true), "Join me", event(ana, "CANCELLED"))).isEqualTo(400);
		answer(ben, ana, "accept");

		// Rule 18: deleting the account removes the friendships and the invites.
		assertThat(status(ana, HttpMethod.DELETE, "/me", null)).isEqualTo(204);
		assertThat(list(ben, "friends")).isEmpty();
		assertThat(db.sql("select count(*) from core.friendships where ? in (requester_id, addressee_id)").param(ana.id())
				.query(Integer.class).single()).isZero();
		assertThat(db.sql("select count(*) from core.event_invites where ? in (from_id, to_id)").param(ana.id())
				.query(Integer.class).single()).isZero();
		// Her plan was cancelled, which queued an email to Ben. The notification worker test later drains every pending
		// email in this shared database, so this one must be skipped (as in AccountApiTest).
		db.sql("update core.users set status = 'SUSPENDED' where id = ?").param(ben.id()).update();
	}

	/** The names on the event's own page, after checking that the feed says the same. */
	@SuppressWarnings("unchecked")
	private List<String> friendsGoing(Actor viewer, UUID event) {
		Map<String, Object> page = call(viewer, HttpMethod.GET, "/events/" + event, null).getBody();
		String category = (String) ((Map<String, Object>) page.get("category")).get("id");
		List<Map<String, Object>> feed = (List<Map<String, Object>>) call(viewer, HttpMethod.GET,
				"/events?category=" + category, null).getBody().get("items");
		assertThat(feed).singleElement().extracting("friendsGoing").isEqualTo(page.get("friendsGoing"));
		// The same people, for their photos, and the same answer from the filter.
		assertThat((List<Map<String, Object>>) page.get("friends")).extracting(friend -> friend.get("firstName"))
				.isEqualTo(page.get("friendsGoing"));
		assertThat((List<?>) call(viewer, HttpMethod.GET, "/events?friendsGoing=true&category=" + category, null).getBody()
				.get("items")).hasSize(((List<?>) page.get("friends")).isEmpty() ? 0 : 1);
		return (List<String>) page.get("friendsGoing");
	}

	@Test
	@SuppressWarnings("unchecked")
	void myEventsAreTheOnesJoinedWaitedForOrPosted() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID joined = event(ben, "PUBLISHED");
		UUID full = event(ben, "PUBLISHED");
		UUID own = event(ana, "PUBLISHED");
		event(ben, "PUBLISHED");
		UUID cancelled = event(ben, "CANCELLED");
		UUID removed = event(ben, "PUBLISHED");
		db.sql("update core.events set capacity = 1 where id = ?").param(full).update();
		status(student("First", false), HttpMethod.PUT, "/events/" + full + "/subscription", null);
		for (UUID event : List.of(joined, full, removed)) {
			assertThat(status(ana, HttpMethod.PUT, "/events/" + event + "/subscription", null)).isEqualTo(200);
		}
		// Straight in the database, so no email is queued for the notification worker test.
		db.sql("update core.events set status = 'REMOVED' where id = ?").param(removed).update();
		db.sql("insert into core.subscriptions (user_id, event_id) values (?, ?)").params(ana.id(), cancelled).update();
		// Hiding it only takes it out of the feed, and an own event not even out of that.
		status(ana, HttpMethod.PUT, "/events/" + joined + "/hidden", null);
		status(ana, HttpMethod.PUT, "/events/" + own + "/hidden", null);
		assertThat((List<Map<String, Object>>) call(ana, HttpMethod.GET, "/events?limit=100", null).getBody().get("items"))
				.extracting(item -> item.get("id")).contains(own.toString())
				.doesNotContain(joined.toString(), cancelled.toString(), removed.toString());

		assertThat((List<Map<String, Object>>) call(ana, HttpMethod.GET, "/events?mine=true&limit=100", null).getBody()
				.get("items")).extracting(item -> item.get("id"), item -> item.get("myStatus"))
				.containsExactlyInAnyOrder(tuple(joined.toString(), "GOING"), tuple(full.toString(), "WAITLISTED"),
						tuple(own.toString(), "NONE"), tuple(cancelled.toString(), "GOING"));
	}

	@Test
	void onlyFriendsSeeWhoIsGoingAndOnlyWhileFriends() {
		Actor ana = student("Ana Silva", true);
		Actor ben = student("Ben Jones", true);
		Actor cleo = student("Cleo Roy", true);
		UUID event = event(student("Host", false), "PUBLISHED");
		String join = "/events/" + event + "/subscription";
		assertThat(call(ana, HttpMethod.PUT, join, null).getBody()).containsEntry("friendsGoing", List.of());
		status(cleo, HttpMethod.PUT, join, null);
		assertThat(friendsGoing(ben, event)).isEmpty();
		hi(ana, ben, "Hi", null);
		assertThat(friendsGoing(ben, event)).isEmpty();

		answer(ben, ana, "accept");
		assertThat(friendsGoing(ben, event)).containsExactly("Ana");
		assertThat(friendsGoing(cleo, event)).isEmpty();
		hi(cleo, ben, "Hi", null);
		answer(ben, cleo, "accept");
		assertThat(friendsGoing(ben, event)).containsExactly("Ana", "Cleo");
		// Joining keeps them in the answer, and the friends now see Ben too.
		assertThat(call(ben, HttpMethod.PUT, join, null).getBody()).containsEntry("friendsGoing", List.of("Ana", "Cleo"));
		assertThat(friendsGoing(ana, event)).containsExactly("Ben");

		status(ben, HttpMethod.DELETE, "/friends/" + ana.id(), null);
		assertThat(friendsGoing(ben, event)).containsExactly("Cleo");
		assertThat(friendsGoing(ana, event)).isEmpty();
		status(ben, HttpMethod.POST, "/reports", Map.of("userId", cleo.id(), "reason", "OFFENSIVE"));
		assertThat(friendsGoing(ben, event)).isEmpty();
		assertThat(friendsGoing(cleo, event)).isEmpty();
	}

	@Test
	void aFriendOnTheWaitlistOrNowAnOrganiserIsNotShownAsGoing() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		hi(ana, ben, "Hi", null);
		answer(ben, ana, "accept");
		UUID event = event(student("Host", false), "PUBLISHED");
		db.sql("insert into core.waitlist (event_id, user_id) values (?, ?)").params(event, ana.id()).update();
		assertThat(friendsGoing(ben, event)).isEmpty();
		db.sql("insert into core.subscriptions (event_id, user_id) values (?, ?)").params(event, ana.id()).update();
		assertThat(friendsGoing(ben, event)).containsExactly("Ana");
		db.sql("update core.users set role = 'ORGANISER' where id = ?").param(ana.id()).update();
		assertThat(friendsGoing(ben, event)).isEmpty();
	}

	@Test
	void theFriendsFilterAlsoShowsPlansAFriendPosted() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID plan = event(ana, "PUBLISHED");
		db.sql("update core.events set kind = 'PLAN' where id = ?").param(plan).update();
		String filter = "/events?friendsGoing=true&limit=100";
		assertThat((List<?>) call(ben, HttpMethod.GET, filter, null).getBody().get("items")).isEmpty();
		hi(ana, ben, "Hi", null);
		answer(ben, ana, "accept");
		assertThat((List<?>) call(ben, HttpMethod.GET, filter, null).getBody().get("items")).singleElement()
				.extracting("id").isEqualTo(plan.toString());
		assertThat((List<?>) call(ana, HttpMethod.GET, filter, null).getBody().get("items")).isEmpty();
	}

	@Test
	void aNewOrganiserStopsSharingContactsWithFriends() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		call(ana, HttpMethod.PATCH, "/me", Map.of("whatsapp", "+351912345678"));
		hi(ana, ben, "Hi", null);
		answer(ben, ana, "accept");
		assertThat(list(ben, "friends")).hasSize(1);
		db.sql("update core.users set role = 'ORGANISER' where id = ?").param(ana.id()).update();
		assertThat(list(ben, "friends")).isEmpty();
	}

	@Test
	void sayingHiToEachOtherAtTheSameMomentMakesFriends() {
		for (int i = 0; i < 10; i++) {
			Actor ana = student("Ana", true);
			Actor ben = student("Ben", true);
			CompletableFuture<Integer> first = CompletableFuture.supplyAsync(() -> hi(ana, ben, "Hi", null));
			CompletableFuture<Integer> second = CompletableFuture.supplyAsync(() -> hi(ben, ana, "Hi", null));
			assertThat(List.of(first.join(), second.join())).containsOnly(200);
			assertThat(list(ana, "friends")).hasSize(1);
		}
	}

	@Test
	void aRequestWaitsForAnAccountThatIsBeingDeleted() throws Exception {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		CompletableFuture<Integer> request = new TransactionTemplate(transactions).execute(tx -> {
			db.sql("select id from core.users where id = ? for update").param(ben.id()).query(UUID.class).single();
			CompletableFuture<Integer> started = CompletableFuture.supplyAsync(() -> hi(ana, ben, "Hi", null));
			assertThatThrownBy(() -> started.get(1, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
			db.sql("update core.users set status = 'DELETED' where id = ?").param(ben.id()).update();
			return started;
		});
		assertThat(request.get(10, TimeUnit.SECONDS)).isEqualTo(404);
		assertThat(db.sql("select count(*) from core.friendships where addressee_id = ?").param(ben.id())
				.query(Integer.class).single()).isZero();
	}

	/** F22, F4: read with one query for everyone, so also the people without a country, and every host on the page. */
	@Test
	void peopleGoingAndTheHostsOfTheFeedAreAllShown() {
		Actor host = student("Hana Host", false);
		Actor other = student("Oli Other", false);
		Actor ana = student("Ana Going", false);
		Actor ben = student("Ben Going", false);
		UUID hike = event(host, "PUBLISHED");
		UUID dinner = event(other, "PUBLISHED");
		db.sql("update core.student_profiles set home_country = 'DE' where user_id = ?").param(ana.id()).update();
		for (Actor going : List.of(ben, ana)) {
			assertThat(status(going, HttpMethod.PUT, "/events/" + hike + "/subscription", null)).isEqualTo(200);
		}
		Map<String, Object> expected = new HashMap<>();
		expected.put("firstName", "Ben");
		expected.put("homeCountry", null);
		assertThat(call(ana, HttpMethod.GET, "/events/" + hike, null).getBody().get("participants"))
				.isEqualTo(List.of(Map.of("firstName", "Ana", "homeCountry", "DE"), expected));
		assertThat(call(other, HttpMethod.GET, "/events/" + hike, null).getBody().get("participants")).isNull();
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> feed = (List<Map<String, Object>>) call(ana, HttpMethod.GET, "/events?limit=100", null)
				.getBody().get("items");
		assertThat(feed.stream().filter(item -> List.of(hike.toString(), dinner.toString()).contains(item.get("id")))
				.map(item -> item.get("hostName"))).containsExactlyInAnyOrder("Hana", "Oli");
	}
}
