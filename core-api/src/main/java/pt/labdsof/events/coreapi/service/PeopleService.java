package pt.labdsof.events.coreapi.service;

import java.util.List;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.config.DemoData;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.store.FriendSql;
import pt.labdsof.events.coreapi.store.PromptSql;

/** Students who arrived around the same time, and profile photos (F26, rule 23). */
@Service
@Profile("postgres")
public class PeopleService {
	public static final int MAX_PHOTO_BYTES = 100 * 1024;
	static final int LIST_SIZE = 20;
	/** With fewer people than this within a week, the list also covers the month around the arrival date. */
	static final int ENOUGH = 6;

	/** {@code me} and {@code o} are friends (rule 7). */
	static final String FRIENDS = """
			exists (select from core.friendships f where f.status = 'ACCEPTED'
				and ((f.requester_id = me.id and f.addressee_id = o.id)
					or (f.requester_id = o.id and f.addressee_id = me.id)))
			""";

	private static final String BOTH = """
			from core.users me join core.users o on o.id = :other where me.id = :me and
			""" + FriendSql.REACHABLE;

	/**
	 * Rule 23: whether the student {@code me} may see the student {@code o}. Both opted in, both are active students
	 * of the same university, and {@code o} is still here. The demo accounts have no university, and their password
	 * is public: "is not distinct from" lets them see each other and never a real student.
	 */
	private static final String VISIBLE = " " + """
			from core.users me
			join core.student_profiles mine on mine.user_id = me.id and mine.discoverable
			join core.users o on o.id <> me.id and o.university_id is not distinct from me.university_id
			join core.student_profiles p on p.user_id = o.id and p.discoverable
			where me.id = :me
			and o.departure_date >= (now() at time zone 'Europe/Lisbon')::date
			and
			""" + FriendSql.REACHABLE;

	private final JdbcClient db;

	public PeopleService(JdbcClient db) {
		this.db = db;
	}

	/**
	 * The most interests in common first, then a common language, then the closest arrival. No AI. Someone the
	 * student said hi to, or who waits for their answer, is in their friends (F8) instead. Someone they turned down or
	 * removed stays here, so they can change their mind.
	 */
	public List<Person> around(UUID me) {
		return db.sql("""
				with near as (
					select o.id, o.name, p.home_country, p.languages, p.photo is not null as has_photo,
						abs(o.arrival_date - me.arrival_date) as days,
						p.languages && mine.languages as talk,
						array(select c.name from core.student_interests a
							join core.student_interests b on b.category_id = a.category_id and b.user_id = me.id
							join core.categories c on c.id = a.category_id
							where a.user_id = o.id order by c.name) as shared,
				""" + PromptSql.of("o.id") + VISIBLE + """
					and not exists (select from core.friendships f where (f.requester_id = me.id and f.addressee_id = o.id)
						or (f.requester_id = o.id and f.addressee_id = me.id and f.status in ('PENDING','ACCEPTED')))
					and abs(o.arrival_date - me.arrival_date) <= 30
				), counted as (select *, count(*) filter (where days <= 7) over () as this_week from near)
				select * from counted where days <= 7 or this_week < :enough
				order by cardinality(shared) desc, talk desc, days, id limit :size
				""").param("me", me).param("enough", ENOUGH).param("size", LIST_SIZE)
				.query((rs, row) -> Person.of(rs.getObject("id", UUID.class), rs.getString("name"),
						rs.getString("home_country"), List.of((String[]) rs.getArray("languages").getArray()),
						rs.getBoolean("has_photo"), rs.getInt("days"),
						List.of((String[]) rs.getArray("shared").getArray()), PromptSql.read(rs)))
				.list();
	}

	/** Whether {@code me} may see {@code other} in the list, whenever they arrived. */
	boolean canSee(UUID me, UUID other) {
		return check("select exists(select " + VISIBLE + " and o.id = :other)", me, other);
	}

	/**
	 * One change at a time per student, so parallel calls can't pass a limit, and one per pair of students. The other
	 * student's account can't be deleted meanwhile (rule 18). Call it in a transaction, before checking anything.
	 */
	void lock(UUID me, UUID other) {
		db.sql("select id from core.users where id = ? for no key update").param(me).query(UUID.class).single();
		db.sql("select id from core.users where id = ? for key share").param(other).query(UUID.class).optional();
		db.sql("""
				select requester_id from core.friendships
				where (requester_id = :me and addressee_id = :other) or (requester_id = :other and addressee_id = :me)
				for update
				""").param("me", me).param("other", other).query(UUID.class).optional();
	}

	boolean areFriends(UUID me, UUID other) {
		return check("select exists(select " + BOTH + " and " + FRIENDS + ")", me, other);
	}

	private boolean saidHi(UUID other, UUID me) {
		return check("select exists(select " + BOTH + """
				 and exists (select from core.friendships f where f.status = 'PENDING'
					and f.requester_id = o.id and f.addressee_id = me.id))
				""", me, other);
	}

	private boolean check(String sql, UUID me, UUID other) {
		return db.sql(sql).param("me", me).param("other", other).query(Boolean.class).single();
	}

	/**
	 * Your own photo, one of a student you may see, of a friend or of someone who said hi, or, for a moderator,
	 * one of a person with an open report.
	 */
	public byte[] photo(CurrentUser user, UUID owner) {
		boolean allowed = owner.equals(user.id());
		if (!allowed && user.is(Role.MODERATOR) && !user.id().equals(DemoData.MODERATOR_ID)) {
			allowed = db.sql("select exists(select from core.reports where user_id = ? and status = 'OPEN')").param(owner)
					.query(Boolean.class).single();
		} else if (!allowed) {
			allowed = canSee(user.id(), owner) || areFriends(user.id(), owner) || saidHi(owner, user.id());
		}
		// The same answer for "not allowed" and "no photo", so it doesn't reveal who has an account.
		if (!allowed) {
			throw ApiException.notFound("Photo");
		}
		return db.sql("select photo from core.student_profiles where user_id = ? and photo is not null").param(owner)
				.query(byte[].class).optional().orElseThrow(() -> ApiException.notFound("Photo"));
	}

	public void savePhoto(CurrentUser user, byte[] photo) {
		if (!user.is(Role.STUDENT)) {
			throw ApiException.forbidden("FORBIDDEN", "Only students have a profile photo");
		}
		if (photo.length > MAX_PHOTO_BYTES) {
			throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "PHOTO_TOO_LARGE", "Choose a smaller photo.");
		}
		if (photo.length < 4 || (photo[0] & 0xFF) != 0xFF || (photo[1] & 0xFF) != 0xD8 || (photo[2] & 0xFF) != 0xFF) {
			throw ApiException.invalid("INVALID_PHOTO", "Send the photo as a JPEG image.");
		}
		db.sql("""
				insert into core.student_profiles (user_id, photo) values (?, ?)
				on conflict (user_id) do update set photo = excluded.photo
				""").params(user.id(), photo).update();
	}

	public void deletePhoto(UUID user) {
		db.sql("update core.student_profiles set photo = null where user_id = ?").param(user).update();
	}
}
