package pt.labdsof.events.coreapi.store;

/** Who counts as a friend (rule 7), shared by every query that shows something only to friends. */
public final class FriendSql {
	/**
	 * {@code me} and {@code o} can reach each other: both are students, {@code o} is active and neither has reported
	 * the other. A student who becomes an organiser leaves the list and their friends, and stops sharing contacts.
	 */
	public static final String REACHABLE = """
			me.role = 'STUDENT' and o.role = 'STUDENT' and o.status = 'ACTIVE'
			and not exists (select from core.reports r where (r.reporter_id = me.id and r.user_id = o.id)
				or (r.reporter_id = o.id and r.user_id = me.id))
			""";

	/** The {@code id} and {@code name} of the friends of the student {@code :me}. */
	public static final String MY_FRIENDS = """
			select o.id, o.name from core.friendships f join core.users me on me.id = :me
			join core.users o on o.id = case when f.requester_id = me.id then f.addressee_id else f.requester_id end
			where f.status = 'ACCEPTED' and me.id in (f.requester_id, f.addressee_id) and
			""" + REACHABLE;

	private FriendSql() {
	}
}
