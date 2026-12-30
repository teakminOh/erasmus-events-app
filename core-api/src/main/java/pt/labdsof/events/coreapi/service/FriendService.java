package pt.labdsof.events.coreapi.service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.store.FriendSql;

/**
 * Saying hi, friends and event invites (F8, F27, rules 7 and 24). A request carries a short note and, optionally,
 * an invite. Friends see the Instagram and WhatsApp each of them chose to add; the conversation happens there.
 */
@Service
@Profile("postgres")
public class FriendService {
	static final int REQUESTS_PER_DAY = 20;

	/** Events {@code :me} can invite someone to: upcoming, not reported, and their own or one they are going to. */
	private static final String INVITABLE = """
			from core.v_active_events e join core.events ev on ev.id = e.id
			where e.starts_at > now() and (ev.organiser_id = :me
				or exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = :me))
			""";

	/** The invite {@code i} is still useful to {@code :me}: not dismissed or hidden, and they are not going or waiting. */
	private static final String OPEN_INVITE = """
			i.to_id = :me and not i.dismissed and e.starts_at > now()
			and not exists (select from core.subscriptions s where s.event_id = e.id and s.user_id = :me)
			and not exists (select from core.waitlist w where w.event_id = e.id and w.user_id = :me)
			and not exists (select from core.hidden_events h where h.event_id = e.id and h.user_id = :me)
			""";

	private final JdbcClient db;
	private final PeopleService people;

	public FriendService(JdbcClient db, PeopleService people) {
		this.db = db;
		this.people = people;
	}

	public record EventRef(UUID id, String title, Instant startsAt) { }

	public record Friend(UUID id, String firstName, String homeCountry, List<String> languages, boolean hasPhoto,
			String instagram, String whatsapp) {
		public Friend {
			languages = List.copyOf(languages);
		}
	}

	/** Someone who said hi and waits for an answer. */
	public record Request(UUID id, String firstName, String homeCountry, List<String> languages, boolean hasPhoto,
			String message, EventRef event) {
		public Request {
			languages = List.copyOf(languages);
		}
	}

	public record Sent(UUID id, String firstName, boolean hasPhoto) { }

	public record Invite(UUID fromId, String firstName, boolean hasPhoto, EventRef event) { }

	public record Overview(List<Friend> friends, List<Request> requests, List<Sent> sent, List<Invite> invites) {
		public Overview {
			friends = List.copyOf(friends);
			requests = List.copyOf(requests);
			sent = List.copyOf(sent);
			invites = List.copyOf(invites);
		}
	}

	/** What saying hi did: {@code friends} when the other person had already said hi, so no message was sent. */
	public record Answer(boolean friends) { }

	private record Pair(UUID requesterId, String status) { }

	/** A declined request still looks sent to the person who sent it: being turned down isn't announced. */
	@Transactional(readOnly = true)
	public Overview overview(UUID me) {
		List<Friend> friends = new ArrayList<>();
		List<Request> requests = new ArrayList<>();
		List<Sent> sent = new ArrayList<>();
		db.sql("""
				select f.status, f.requester_id = me.id as mine, f.message, o.id, o.name, p.home_country,
					coalesce(p.languages, '{}') as languages, p.photo is not null as has_photo, p.instagram, p.whatsapp,
					invite.event_id, invite.title, invite.starts_at
				from core.friendships f join core.users me on me.id = :me
				join core.users o on o.id = case when f.requester_id = me.id then f.addressee_id else f.requester_id end
				left join core.student_profiles p on p.user_id = o.id
				left join lateral (select e.id as event_id, e.title, e.starts_at
					from core.event_invites i join core.v_active_events e on e.id = i.event_id
					where i.from_id = o.id and""" + " " + OPEN_INVITE + """
					order by i.created_at limit 1) invite on f.status = 'PENDING'
				where me.id in (f.requester_id, f.addressee_id)
				and""" + " " + FriendSql.REACHABLE + """
				order by f.created_at desc, o.id
				""").param("me", me).query(rs -> {
					String status = rs.getString("status");
					boolean mine = rs.getBoolean("mine");
					UUID id = rs.getObject("id", UUID.class);
					String name = Person.firstName(rs.getString("name"));
					boolean photo = rs.getBoolean("has_photo");
					if ("ACCEPTED".equals(status)) {
						friends.add(new Friend(id, name, rs.getString("home_country"), languages(rs), photo,
								rs.getString("instagram"), rs.getString("whatsapp")));
					} else if (mine && !"REMOVED".equals(status)) {
						sent.add(new Sent(id, name, photo));
					} else if (!mine && "PENDING".equals(status)) {
						requests.add(new Request(id, name, rs.getString("home_country"), languages(rs), photo,
								rs.getString("message"), rs.getObject("event_id") == null ? null : event(rs)));
					}
				});
		List<Invite> invites = db.sql("""
				select o.id, o.name, p.photo is not null as has_photo, e.id as event_id, e.title, e.starts_at
				from core.event_invites i join core.v_active_events e on e.id = i.event_id
				join core.users me on me.id = i.to_id join core.users o on o.id = i.from_id
				left join core.student_profiles p on p.user_id = o.id
				where""" + " " + OPEN_INVITE + " and " + PeopleService.FRIENDS + " and " + FriendSql.REACHABLE + """
				order by e.starts_at, o.id
				""").param("me", me).query((rs, row) -> new Invite(rs.getObject("id", UUID.class),
						Person.firstName(rs.getString("name")), rs.getBoolean("has_photo"), event(rs))).list();
		return new Overview(friends, requests, sent, invites);
	}

	private static EventRef event(ResultSet rs) throws SQLException {
		return new EventRef(rs.getObject("event_id", UUID.class), rs.getString("title"),
				rs.getTimestamp("starts_at").toInstant());
	}

	private static List<String> languages(ResultSet rs) throws SQLException {
		return List.of((String[]) rs.getArray("languages").getArray());
	}

	public List<EventRef> invitable(UUID me) {
		return db.sql("select e.id as event_id, e.title, e.starts_at " + INVITABLE + " order by e.starts_at, e.id limit 50")
				.param("me", me).query((rs, row) -> event(rs)).list();
	}

	/**
	 * Rule 7. Only to someone the sender can see in "Around the same time as you", so it can't be used to reach
	 * someone by id. If the other person has already said hi, this accepts them.
	 */
	@Transactional
	public Answer request(UUID me, UUID other, String message, UUID event) {
		lock(me, other);
		Optional<Pair> pair = pair(me, other);
		if (pair.isEmpty() || !"ACCEPTED".equals(pair.get().status())) {
			if (!people.canSee(me, other)) {
				throw ApiException.notFound("Person");
			}
		}
		if (pair.isPresent()) {
			boolean mine = pair.get().requesterId().equals(me);
			switch (pair.get().status()) {
				case "ACCEPTED" -> throw ApiException.conflict("ALREADY_FRIENDS", "You are already friends");
				case "PENDING" -> {
					if (mine) {
						throw alreadySent();
					}
					accept(me, other);
					if (event != null) {
						invite(me, other, event);
					}
					return new Answer(true);
				}
				default -> {
					if (mine) {
						throw alreadySent();
					}
					// I turned them down, or ended the friendship, and changed my mind.
					deletePair(me, other);
				}
			}
		}
		if (db.sql("""
				select count(*) from core.friendships where requester_id = ? and status <> 'REMOVED'
					and created_at > now() - interval '1 day'
				""").param(me).query(Integer.class).single() >= REQUESTS_PER_DAY) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS",
					"You have said hi to a lot of people today. Try again tomorrow.");
		}
		String text = message == null || message.isBlank() ? null : message.strip();
		if (db.sql("""
				insert into core.friendships (requester_id, addressee_id, message) values (?, ?, cast(? as text))
				on conflict do nothing
				""").param(me).param(other).param(text).update() != 1) {
			// They said hi at the same moment and their request was saved first: this accepts it.
			return request(me, other, message, event);
		}
		if (event != null) {
			saveInvite(me, other, event);
		}
		return new Answer(false);
	}

	/**
	 * One change at a time per student, so parallel calls can't pass the daily limit. The other student's account can't
	 * be deleted meanwhile (rule 18). These two locks don't block two students who write to each other.
	 */
	private void lock(UUID me, UUID other) {
		db.sql("select id from core.users where id = ? for no key update").param(me).query(UUID.class).single();
		db.sql("select id from core.users where id = ? for key share").param(other).query(UUID.class).optional();
	}

	private static ApiException alreadySent() {
		return ApiException.conflict("ALREADY_SENT", "You have already said hi. They haven't answered yet.");
	}

	private Optional<Pair> pair(UUID me, UUID other) {
		return db.sql("""
				select requester_id, status from core.friendships
				where (requester_id = :me and addressee_id = :other) or (requester_id = :other and addressee_id = :me)
				for update
				""").param("me", me).param("other", other).query(Pair.class).optional();
	}

	private void deletePair(UUID me, UUID other) {
		db.sql("""
				delete from core.friendships
				where (requester_id = :me and addressee_id = :other) or (requester_id = :other and addressee_id = :me)
				""").param("me", me).param("other", other).update();
	}

	public void accept(UUID me, UUID requester) {
		answer(me, requester, "ACCEPTED");
	}

	public void decline(UUID me, UUID requester) {
		answer(me, requester, "DECLINED");
	}

	private void answer(UUID me, UUID requester, String status) {
		if (db.sql("""
				update core.friendships set status = ? where requester_id = ? and addressee_id = ? and status = 'PENDING'
				""").params(status, requester, me).update() != 1) {
			throw ApiException.notFound("Request");
		}
	}

	/** Ends a friendship: both lose the contact links at once, and the other person can't ask again. */
	@Transactional
	public void remove(UUID me, UUID other) {
		lock(me, other);
		if (pair(me, other).filter(pair -> "ACCEPTED".equals(pair.status())).isEmpty()) {
			throw ApiException.notFound("Friend");
		}
		deletePair(me, other);
		db.sql("insert into core.friendships (requester_id, addressee_id, status) values (?, ?, 'REMOVED')")
				.params(other, me).update();
	}

	@Transactional
	public void invite(UUID me, UUID friend, UUID event) {
		lock(me, friend);
		if (!people.areFriends(me, friend)) {
			throw ApiException.notFound("Friend");
		}
		saveInvite(me, friend, event);
	}

	/** Inviting twice changes nothing, so a dismissed invite doesn't come back. */
	private void saveInvite(UUID me, UUID other, UUID event) {
		if (!db.sql("select exists(select " + INVITABLE + " and e.id = :event)").param("me", me).param("event", event)
				.query(Boolean.class).single()) {
			throw ApiException.invalid("CANNOT_INVITE", "You can invite people to your own plans and events you're going to.");
		}
		db.sql("insert into core.event_invites (from_id, to_id, event_id) values (?, ?, ?) on conflict do nothing")
				.params(me, other, event).update();
	}

	public void dismiss(UUID me, UUID from, UUID event) {
		db.sql("update core.event_invites set dismissed = true where to_id = ? and from_id = ? and event_id = ?")
				.params(me, from, event).update();
	}
}
