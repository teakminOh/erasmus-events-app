package pt.labdsof.events.coreapi.service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.domain.Prompt;
import pt.labdsof.events.coreapi.store.FriendSql;
import pt.labdsof.events.coreapi.store.PromptSql;

/**
 * Chat between friends (F28, rule 26). Only friends can write. Someone a friend removed can still read and report the
 * chat; the one who removed them no longer has it. A report closes it for both.
 */
@Service
@Profile("postgres")
public class ChatService {
	static final int PER_MINUTE = 30;
	static final int PAGE = 50;

	/** The messages {@code m} between {@code me} and {@code o} that {@code me} still has. */
	private static final String IN_CHAT = """
			least(m.sender_id, m.recipient_id) = least(me.id, o.id)
			and greatest(m.sender_id, m.recipient_id) = greatest(me.id, o.id)
			and m.hidden_from is distinct from me.id
			""";

	private final JdbcClient db;
	private final PeopleService people;

	public ChatService(JdbcClient db, PeopleService people) {
		this.db = db;
		this.people = people;
	}

	public record EventRef(UUID id, String title, Instant startsAt) {
		static EventRef of(ResultSet rs) throws SQLException {
			return rs.getObject("event_id") == null ? null : new EventRef(rs.getObject("event_id", UUID.class),
					rs.getString("title"), rs.getTimestamp("starts_at").toInstant());
		}
	}

	/** The last message of a chat. {@code sharesEvent}: it has an event, with or without a text. */
	public record Last(String text, boolean sharesEvent, boolean mine, Instant sentAt) { }

	/**
	 * A friend, or someone who removed the student ({@code canWrite} is false), and their last message. It is the
	 * student's turn when the friend wrote last. {@code sharedInterests} and {@code prompts} are for ideas on
	 * what to write.
	 */
	public record Chat(UUID id, String firstName, boolean hasPhoto, boolean canWrite, String instagram, String whatsapp,
			List<String> sharedInterests, List<Prompt> prompts, Last last, int unread, boolean yourTurn) {
		public Chat {
			prompts = List.copyOf(prompts);
			sharedInterests = List.copyOf(sharedInterests);
		}
	}

	/**
	 * {@code eventGone}: it had an event that is over, cancelled or reported. {@code quote}: the answer from the
	 * reader's profile that a hi replied to (F29).
	 */
	public record Message(UUID id, boolean mine, String text, Prompt quote, EventRef event, boolean eventGone, Instant sentAt) { }

	/** The newest messages, oldest first. {@code more}: there are older ones. */
	public record Page(boolean canWrite, List<Message> items, boolean more) {
		public Page {
			items = List.copyOf(items);
		}
	}

	/** Every friend, also before the first message. Whoever waits for an answer comes first, then the newest. */
	public List<Chat> chats(UUID me) {
		return db.sql("""
				select o.id, o.name, coalesce(p.photo is not null and friend.yes, false) as has_photo, friend.yes as can_write,
					case when friend.yes then p.instagram end as instagram, case when friend.yes then p.whatsapp end as whatsapp,
					array(select c.name from core.student_interests a
						join core.student_interests b on b.category_id = a.category_id and b.user_id = me.id
						join core.categories c on c.id = a.category_id
						where a.user_id = o.id and p.discoverable and friend.yes order by c.name) as shared,
				""" + PromptSql.of("case when friend.yes then o.id end") + """
					,
					last.body, last.event_id is not null as shares_event, last.sender_id = me.id as mine, last.sent_at,
					(select count(*) from core.messages m where m.recipient_id = me.id and m.sender_id = o.id
						and m.read_at is null and m.hidden_from is distinct from me.id) as unread
				from core.users me
				cross join lateral (
					select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id
					from core.friendships f where f.status = 'ACCEPTED' and (f.requester_id = me.id or f.addressee_id = me.id)
					union
					select case when m.sender_id = me.id then m.recipient_id else m.sender_id end
					from core.messages m where (m.sender_id = me.id or m.recipient_id = me.id)
						and m.hidden_from is distinct from me.id
				) other
				join core.users o on o.id = other.id
				left join core.student_profiles p on p.user_id = o.id
				cross join lateral (select""" + " " + PeopleService.FRIENDS + """
					as yes) friend
				left join lateral (select m.* from core.messages m where""" + " " + IN_CHAT + """
					order by m.sent_at desc, m.id desc limit 1) last on true
				where me.id = :me and""" + " " + FriendSql.REACHABLE + """
				order by coalesce(friend.yes and last.sender_id = o.id, false) desc, last.sent_at desc nulls last, o.id
				""").param("me", me).query((rs, row) -> {
					boolean canWrite = rs.getBoolean("can_write");
					Last last = rs.getTimestamp("sent_at") == null ? null : new Last(rs.getString("body"),
							rs.getBoolean("shares_event"), rs.getBoolean("mine"), rs.getTimestamp("sent_at").toInstant());
					return new Chat(rs.getObject("id", UUID.class), Person.firstName(rs.getString("name")),
							rs.getBoolean("has_photo"), canWrite, rs.getString("instagram"), rs.getString("whatsapp"),
							List.of((String[]) rs.getArray("shared").getArray()), PromptSql.read(rs), last, rs.getInt("unread"),
							canWrite && last != null && !last.mine());
				}).list();
	}

	/** One page, up to the newest message or to the one {@code before} another. */
	@Transactional(readOnly = true)
	public Page messages(UUID me, UUID other, UUID before) {
		boolean friends = people.areFriends(me, other);
		List<Message> found = new ArrayList<>(db.sql("select m.id, m.sender_id = me.id as mine, m.body,"
				+ " m.quote_prompt, m.quote_answer, m.sent_at,"
				+ " e.id as event_id, e.title, e.starts_at, m.event_id is not null and e.id is null as event_gone"
				+ " from core.users me join core.users o on o.id = :other join core.messages m on " + IN_CHAT + """
				left join core.v_active_events e on e.id = m.event_id
				where me.id = :me and""" + " " + FriendSql.REACHABLE + """
				and (cast(:before as uuid) is null or (m.sent_at, m.id) < (select b.sent_at, b.id from core.messages b
					where b.id = :before and me.id in (b.sender_id, b.recipient_id)))
				order by m.sent_at desc, m.id desc limit :size
				""").param("me", me).param("other", other).param("before", before).param("size", PAGE + 1)
				.query((rs, row) -> message(rs)).list());
		if (found.isEmpty() && !friends && before == null) {
			throw ApiException.notFound("Chat");
		}
		boolean more = found.size() > PAGE;
		if (more) {
			found.remove(PAGE);
		}
		Collections.reverse(found);
		return new Page(friends, found, more);
	}

	private static Message message(ResultSet rs) throws SQLException {
		return new Message(rs.getObject("id", UUID.class), rs.getBoolean("mine"), rs.getString("body"),
				PromptSql.quote(rs), EventRef.of(rs),				rs.getBoolean("event_gone"), rs.getTimestamp("sent_at").toInstant());
	}

	/**
	 * Sends a text, an upcoming event, or both. Sending the same {@code id} again changes nothing. Whether they are
	 * friends is checked with the friendship locked, so nothing arrives after one of them ended it.
	 */
	@Transactional
	public Message send(UUID me, UUID other, UUID id, String text, UUID event) {
		people.lock(me, other);
		if (!people.areFriends(me, other)) {
			throw ApiException.notFound("Friend");
		}
		String body = text == null || text.isBlank() ? null : text.strip();
		if (body == null && event == null) {
			throw ApiException.invalid("EMPTY_MESSAGE", "Write a message or choose an event.");
		}
		if (!db.sql("select exists(select from core.messages where id = ?)").param(id).query(Boolean.class).single()) {
			if (db.sql("select count(*) from core.messages where sender_id = ? and sent_at > now() - interval '1 minute'")
					.param(me).query(Integer.class).single() >= PER_MINUTE) {
				throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_MESSAGES",
						"You're writing very fast. Wait a minute and send it again.");
			}
			if (event != null && !db.sql("select exists(select from core.v_active_events where id = ? and starts_at > now())")
					.param(event).query(Boolean.class).single()) {
				throw ApiException.invalid("EVENT_UNAVAILABLE", "This event is no longer available.");
			}
			save(me, other, id, body, event, null);
		}
		return db.sql("""
				select m.id, true as mine, m.body, m.quote_prompt, m.quote_answer, m.sent_at, e.id as event_id, e.title, e.starts_at,
					m.event_id is not null and e.id is null as event_gone
				from core.messages m left join core.v_active_events e on e.id = m.event_id
				where m.id = ? and m.sender_id = ? and m.recipient_id = ?
				""").params(id, me, other).query((rs, row) -> message(rs)).optional()
				.orElseThrow(() -> ApiException.conflict("MESSAGE_ID_TAKEN", "Send the message again."));
	}

	/** Saves a new message. The caller has checked that {@code from} may write to {@code to}. */
	void save(UUID from, UUID to, UUID id, String text, UUID event, Prompt quote) {
		db.sql("""
				insert into core.messages (id, sender_id, recipient_id, body, event_id, quote_prompt, quote_answer)
				values (?, ?, ?, cast(? as text), cast(? as uuid), cast(? as text), cast(? as text)) on conflict (id) do nothing
				""").params(id, from, to, text, event, quote == null ? null : quote.prompt().name(),
						quote == null ? null : quote.answer()).update();
	}

	/**
	 * The hi that was accepted becomes the first message, with its invite and its own time. Its reader has seen it, as
	 * the request. A hi without a text or an invite leaves the chat empty.
	 */
	void saveHi(UUID requester, UUID addressee) {
		db.sql("""
				with invite as (delete from core.event_invites where from_id = :from and to_id = :to returning event_id)
				insert into core.messages (id, sender_id, recipient_id, body, event_id, quote_prompt, quote_answer, sent_at,
					read_at)
				select gen_random_uuid(), :from, :to, f.message, i.event_id, f.quote_prompt, f.quote_answer, f.created_at, now()
				from core.friendships f left join (select event_id from invite limit 1) i on true
				where f.requester_id = :from and f.addressee_id = :to and (f.message is not null or i.event_id is not null)
				""").param("from", requester).param("to", addressee).update();
	}

	/** {@code me} ended the friendship and no longer has the chat. What neither of them has any more is deleted. */
	void hide(UUID me, UUID other) {
		String between = " ((sender_id = :me and recipient_id = :other) or (sender_id = :other and recipient_id = :me))";
		db.sql("delete from core.messages where hidden_from = :other and" + between).param("me", me).param("other", other)
				.update();
		db.sql("update core.messages set hidden_from = :me where" + between).param("me", me).param("other", other).update();
	}

	/**
	 * Marks what {@code other} wrote as read, up to the message the student has on the screen. The sender is never told.
	 */
	public void read(UUID me, UUID other, UUID last) {
		db.sql("""
				update core.messages set read_at = now() where recipient_id = :me and sender_id = :other and read_at is null
					and sent_at <= (select sent_at from core.messages where id = :last and :me in (sender_id, recipient_id))
				""").param("me", me).param("other", other).param("last", last).update();
	}
}
