package pt.labdsof.events.coreapi;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import static org.assertj.core.api.Assertions.assertThat;

/** F28 (rule 26): who can write, who can read, and what stays when a friendship ends. */
class ChatApiTest extends StudentsApiTest {

	private int send(Actor from, Actor to, UUID id, String text, UUID event) {
		Map<String, Object> body = new HashMap<>();
		body.put("id", id);
		body.put("text", text);
		body.put("eventId", event);
		return status(from, HttpMethod.POST, "/chats/" + to.id() + "/messages", body);
	}

	private int send(Actor from, Actor to, String text) {
		return send(from, to, UUID.randomUUID(), text, null);
	}

	private Map<?, ?> chat(Actor me, Actor other) {
		return call(me, HttpMethod.GET, "/chats/" + other.id() + "/messages", null).getBody();
	}

	@SuppressWarnings("unchecked")
	private List<Map<String, Object>> messages(Actor me, Actor other) {
		return (List<Map<String, Object>>) chat(me, other).get("items");
	}

	private List<Object> texts(Actor me, Actor other) {
		return messages(me, other).stream().map(message -> message.get("text")).toList();
	}

	@SuppressWarnings("unchecked")
	private List<Map<String, Object>> chats(Actor me) {
		return (List<Map<String, Object>>) call(me, HttpMethod.GET, "/chats", null).getBody().get("items");
	}

	private int reading(Actor me, Actor other) {
		return status(me, HttpMethod.GET, "/chats/" + other.id() + "/messages", null);
	}

	private void befriend(Actor from, Actor to, String message) {
		assertThat(hi(from, to, message == null ? "Hi" : message, null)).isEqualTo(200);
		if (message == null) {
			// A request from before a hi needed a message or an invite.
			db.sql("update core.friendships set message = null where requester_id = ? and addressee_id = ?")
					.params(from.id(), to.id()).update();
		}
		assertThat(answer(to, from, "accept")).isEqualTo(204);
	}

	private int stored(Actor actor) {
		return db.sql("select count(*) from core.messages where ? in (sender_id, recipient_id)").param(actor.id())
				.query(Integer.class).single();
	}

	@Test
	void friendsWriteToEachOtherAndSeeWhoseTurnItIs() {
		Actor ana = student("Ana Silva", true);
		Actor ben = student("Ben Jones", true);
		assertThat(send(ana, ben, "Too early")).isEqualTo(404);
		hi(ana, ben, "Coffee?", null);
		// A pending request is not a chat.
		assertThat(send(ana, ben, "Hello?")).isEqualTo(404);
		assertThat(send(ben, ana, "Who are you?")).isEqualTo(404);
		assertThat(reading(ben, ana)).isEqualTo(404);
		assertThat(chats(ben)).isEmpty();
		answer(ben, ana, "accept");

		// The hi is the first message, already seen by Ben, who has not answered yet.
		assertThat(texts(ana, ben)).containsExactly("Coffee?");
		assertThat(chats(ben)).singleElement().satisfies(chat -> assertThat(chat).containsEntry("firstName", "Ana")
				.containsEntry("yourTurn", true).containsEntry("unread", 0).containsEntry("canWrite", true));
		assertThat(chats(ana).get(0)).containsEntry("yourTurn", false);

		assertThat(send(ben, ana, "  Yes! Tomorrow?  ")).isEqualTo(200);
		assertThat(send(ben, ana, "At 5?")).isEqualTo(200);
		assertThat(texts(ana, ben)).containsExactly("Coffee?", "Yes! Tomorrow?", "At 5?");
		assertThat(messages(ana, ben)).extracting(message -> message.get("mine")).containsExactly(true, false, false);
		assertThat(chats(ana).get(0)).containsEntry("yourTurn", true).containsEntry("unread", 2);

		// Only what was on the screen is read, and the sender isn't told.
		Object seen = messages(ana, ben).get(1).get("id");
		assertThat(status(ana, HttpMethod.POST, "/chats/" + ben.id() + "/read", Map.of("messageId", seen))).isEqualTo(204);
		assertThat(chats(ana).get(0)).containsEntry("unread", 1);
		assertThat(messages(ben, ana).get(1).keySet()).containsExactlyInAnyOrder("id", "mine", "text", "quote", "event",
				"eventGone", "sentAt");

		// A stranger can't write to them, read the chat or mark it as read.
		Actor eve = student("Eve", true);
		assertThat(send(eve, ana, "Hi")).isEqualTo(404);
		assertThat(reading(eve, ana)).isEqualTo(404);
		Object last = messages(ana, ben).get(2).get("id");
		status(eve, HttpMethod.POST, "/chats/" + ben.id() + "/read", Map.of("messageId", last));
		assertThat(chats(ana).get(0)).containsEntry("unread", 1);
	}

	@Test
	void sendingAgainSavesAMessageOnceAndAnIdCannotBeReused() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		Actor cleo = student("Cleo", true);
		befriend(ana, ben, null);
		befriend(ana, cleo, null);
		// A hi without a text or an invite leaves an empty chat, which is listed too.
		assertThat(messages(ana, ben)).isEmpty();
		assertThat(chats(ana)).hasSize(2).allSatisfy(chat -> assertThat(chat.get("last")).isNull());

		UUID id = UUID.randomUUID();
		CompletableFuture<Integer> twin = CompletableFuture.supplyAsync(() -> send(ana, ben, id, "Once", null));
		assertThat(send(ana, ben, id, "Once", null)).isEqualTo(200);
		assertThat(twin.join()).isEqualTo(200);
		assertThat(texts(ben, ana)).containsExactly("Once");
		assertThat(send(ben, ana, id, "Mine", null)).isEqualTo(409);
		assertThat(send(ana, cleo, id, "Other chat", null)).isEqualTo(409);

		assertThat(send(ana, ben, "   ")).isEqualTo(400);
		assertThat(send(ana, ben, "x".repeat(1001))).isEqualTo(400);
		assertThat(status(ana, HttpMethod.POST, "/chats/" + ben.id() + "/messages", Map.of("text", "No id"))).isEqualTo(400);
	}

	@Test
	void bothHisAreKeptWhenTwoStudentsSayHiToEachOther() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID plan = event(ben, "PUBLISHED");
		hi(ana, ben, "Hi, I'm Ana", null);
		assertThat(hi(ben, ana, "Hey, join my hike", plan)).isEqualTo(200);
		assertThat(texts(ana, ben)).containsExactly("Hi, I'm Ana", "Hey, join my hike");
		assertThat((Map<?, ?>) messages(ana, ben).get(1).get("event")).extracting("title").isEqualTo("Hike");
		assertThat(chats(ana).get(0)).containsEntry("unread", 1).containsEntry("yourTurn", true);
	}

	@Test
	void anEventIsSharedAsACardUntilItIsCancelledOrReported() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		UUID invited = event(ana, "PUBLISHED");
		hi(ana, ben, null, invited);
		answer(ben, ana, "accept");
		UUID shared = event(student("Host", false), "PUBLISHED"); // any upcoming event, not only your own
		assertThat(send(ben, ana, UUID.randomUUID(), null, shared)).isEqualTo(200);
		assertThat(send(ben, ana, UUID.randomUUID(), null, event(ana, "CANCELLED"))).isEqualTo(400);
		assertThat(messages(ana, ben)).extracting(message -> (Object) ((Map<?, ?>) message.get("event")).get("id"))
				.containsExactly(invited.toString(), shared.toString());
		assertThat((Map<?, ?>) chats(ana).get(0).get("last")).extracting("sharesEvent").isEqualTo(true);

		db.sql("update core.events set status = 'CANCELLED' where id = ?").param(invited).update();
		status(ana, HttpMethod.POST, "/reports", Map.of("eventId", shared, "reason", "FAKE"));
		assertThat(messages(ana, ben)).allSatisfy(message -> {
			assertThat(message.get("event")).isNull();
			assertThat(message).containsEntry("eventGone", true);
		});
	}

	@Test
	void removingAFriendHidesTheChatOnlyForTheOneWhoDidIt() {
		Actor ana = student("Ana", true);
		Actor rude = student("Rude", true);
		befriend(rude, ana, "Hi");
		send(rude, ana, "Something rude");
		assertThat(status(rude, HttpMethod.DELETE, "/friends/" + ana.id(), null)).isEqualTo(204);

		assertThat(chats(rude)).isEmpty();
		assertThat(reading(rude, ana)).isEqualTo(404);
		assertThat(send(rude, ana, "One more")).isEqualTo(404);
		// Ana can still read what was said, but not answer.
		assertThat(chat(ana, rude).get("canWrite")).isEqualTo(false);
		assertThat(texts(ana, rude)).containsExactly("Hi", "Something rude");
		assertThat(chats(ana)).singleElement().satisfies(chat -> assertThat(chat).containsEntry("canWrite", false)
				.containsEntry("yourTurn", false).containsEntry("hasPhoto", false));
		assertThat(send(ana, rude, "Why?")).isEqualTo(404);

		// Friends again: the one who ended it starts with an empty chat.
		befriend(rude, ana, "Sorry");
		assertThat(texts(rude, ana)).containsExactly("Sorry");
		assertThat(texts(ana, rude)).containsExactly("Hi", "Something rude", "Sorry");
		// What both of them removed is deleted.
		status(ana, HttpMethod.DELETE, "/friends/" + rude.id(), null);
		assertThat(stored(ana)).isEqualTo(1);
		assertThat(texts(rude, ana)).containsExactly("Sorry");

		// A report closes what is left for both.
		status(rude, HttpMethod.POST, "/reports", Map.of("userId", ana.id(), "reason", "OTHER"));
		assertThat(reading(rude, ana)).isEqualTo(404);
		assertThat(chats(rude)).isEmpty();
	}

	@Test
	void aReportClosesTheChatForBoth() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		befriend(ana, ben, "Hi");
		status(ben, HttpMethod.POST, "/reports", Map.of("userId", ana.id(), "reason", "OFFENSIVE"));
		for (List<Actor> pair : List.of(List.of(ana, ben), List.of(ben, ana))) {
			assertThat(send(pair.get(0), pair.get(1), "Hello")).isEqualTo(404);
			assertThat(reading(pair.get(0), pair.get(1))).isEqualTo(404);
			assertThat(chats(pair.get(0))).isEmpty();
		}
	}

	@Test
	void messagesAreLimitedPerMinuteAndLoadedInPages() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		befriend(ana, ben, null);
		db.sql("""
				insert into core.messages (id, sender_id, recipient_id, body, sent_at)
				select gen_random_uuid(), ?, ?, 'Old ' || n, now() - make_interval(mins => 100 - n) from generate_series(1, 40) n
				""").params(ana.id(), ben.id()).update();
		db.sql("""
				insert into core.messages (id, sender_id, recipient_id, body, sent_at)
				select gen_random_uuid(), ?, ?, 'New ' || n, now() - make_interval(secs => 30 - n) from generate_series(1, 29) n
				""").params(ana.id(), ben.id()).update();
		UUID last = UUID.randomUUID();
		assertThat(send(ana, ben, last, "Thirtieth", null)).isEqualTo(200);
		assertThat(send(ana, ben, "One more")).isEqualTo(429);
		assertThat(send(ana, ben, last, "Thirtieth", null)).isEqualTo(200); // a retry is not another message
		assertThat(send(ben, ana, "The limit is each person's own")).isEqualTo(200);

		Map<?, ?> page = chat(ben, ana);
		assertThat(page.get("more")).isEqualTo(true);
		assertThat(texts(ben, ana)).hasSize(50).startsWith("Old 22").endsWith("Thirtieth", "The limit is each person's own");
		Map<?, ?> older = call(ben, HttpMethod.GET, "/chats/" + ana.id() + "/messages?before="
				+ messages(ben, ana).get(0).get("id"), null).getBody();
		assertThat(older.get("more")).isEqualTo(false);
		assertThat((List<?>) older.get("items")).hasSize(21);
	}

	@Test
	void deletingTheAccountDeletesItsMessages() {
		Actor ana = student("Ana", true);
		Actor ben = student("Ben", true);
		befriend(ana, ben, "Hi");
		send(ben, ana, "Hello");
		assertThat(status(ana, HttpMethod.DELETE, "/me", null)).isEqualTo(204);
		assertThat(stored(ben)).isZero();
		assertThat(chats(ben)).isEmpty();
	}
}
