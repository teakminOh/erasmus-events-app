package pt.labdsof.events.coreapi.config;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import pt.labdsof.events.coreapi.domain.AccountStatus;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.Place;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.store.CategoryStore;
import pt.labdsof.events.coreapi.store.EventStore;
import pt.labdsof.events.coreapi.store.UserStore;

/**
 * Demo data loaded at startup, because the walking skeleton keeps everything in memory.
 * All demo accounts use the password {@value #DEMO_PASSWORD}.
 */
@Component
@Profile("!postgres | demo")
public class DemoData implements ApplicationRunner {

	public static final String DEMO_PASSWORD = "skeleton-demo";

	public static final UUID STUDENT_ID = UUID.fromString("00000000-0000-0000-0000-000000000101");
	public static final UUID ORGANISER_ID = UUID.fromString("00000000-0000-0000-0000-000000000102");
	public static final UUID MODERATOR_ID = UUID.fromString("00000000-0000-0000-0000-000000000103");

	public static final UUID PARTIES = UUID.fromString("00000000-0000-0000-0000-000000000201");
	public static final UUID SPORTS = UUID.fromString("00000000-0000-0000-0000-000000000202");
	public static final UUID CULTURE = UUID.fromString("00000000-0000-0000-0000-000000000203");
	public static final UUID BOARD_GAMES = UUID.fromString("00000000-0000-0000-0000-000000000204");

	private final UserStore users;
	private final CategoryStore categories;
	private final EventStore events;
	private final PasswordEncoder passwordEncoder;
	private final Clock clock;
	private final ObjectProvider<JdbcClient> database;

	DemoData(UserStore users, CategoryStore categories, EventStore events, PasswordEncoder passwordEncoder,
			Clock clock, ObjectProvider<JdbcClient> database) {
		this.users = users;
		this.categories = categories;
		this.events = events;
		this.passwordEncoder = passwordEncoder;
		this.clock = clock;
		this.database = database;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		JdbcClient jdbc = database.getIfAvailable();
		if (jdbc == null || first(jdbc, 1)) {
			accountsAndEvents();
		}
		if (jdbc != null && first(jdbc, 2)) {
			people(jdbc);
		}
		if (jdbc != null && first(jdbc, 3)) {
			friends(jdbc);
		}
		if (jdbc != null && first(jdbc, 4)) {
			// F9: the demo student's friend goes to the event he invites them to.
			jdbc.sql("""
					insert into core.subscriptions (event_id, user_id)
					select e.id, u.id from core.events e, core.users u
					where e.id = '00000000-0000-0000-0000-000000000402' and u.id = ? on conflict do nothing
					""").param(demoPerson(2)).update();
		}
		if (jdbc != null && first(jdbc, 5)) {
			chats(jdbc);
		}
		if (jdbc != null && first(jdbc, 6)) {
			prompts(jdbc);
		}
	}

	/** Concurrent test-service starts must either seed the whole fixture or skip it. */
	private static boolean first(JdbcClient jdbc, int version) {
		return jdbc.sql("insert into core.demo_seed (version) values (?) on conflict do nothing").param(version)
				.update() == 1;
	}

	private void accountsAndEvents() {
		String hash = passwordEncoder.encode(DEMO_PASSWORD);
		users.save(new User(STUDENT_ID, "Demo Student", "demo.student@uni-demo.pt", hash, Role.STUDENT, null,
				AccountStatus.ACTIVE, LocalDate.of(2026, 9, 1), LocalDate.of(2027, 7, 31)));
		users.save(new User(UUID.fromString("00000000-0000-0000-0000-000000000104"), "Test Student",
				"acceptance.student@uni-demo.pt", hash, Role.STUDENT, null, AccountStatus.ACTIVE,
				LocalDate.of(2026, 9, 1), LocalDate.of(2027, 7, 31)));
		users.save(new User(ORGANISER_ID, "Demo Organiser", "demo.organiser@uni-demo.pt", hash, Role.ORGANISER,
				"Erasmus Student Network", AccountStatus.ACTIVE, null, null));
		users.save(new User(MODERATOR_ID, "Demo Moderator", "demo.moderator@uni-demo.pt", hash, Role.MODERATOR, null,
				AccountStatus.ACTIVE, null, null));

		categories.save(new Category(PARTIES, "Parties", true));
		categories.save(new Category(SPORTS, "Sports", true));
		categories.save(new Category(CULTURE, "Culture", true));
		categories.save(new Category(BOARD_GAMES, "Board games", false)); // suggested, waiting for a moderator
		// The Erasmus categories, with the ids of migration 20261203000100, so quick plans work locally (F20, F25).
		String[] erasmus = { "Weekend trip", "Hike & nature", "Language exchange", "Food & drinks", "Study group" };
		for (int i = 0; i < erasmus.length; i++) {
			categories.save(new Category(UUID.fromString("6a0c1f2e-0001-4c5e-9b1a-00000000000" + (i + 1)), erasmus[i],
					true));
		}

		Place bar = new Place("Student Union Bar", "Main Campus, Building A");
		Place hall = new Place("University Sports Hall", "Main Campus, Building F");
		// Dates relative to startup, so the events are always upcoming.
		Instant now = clock.instant();
		event("00000000-0000-0000-0000-000000000401", PARTIES, bar, "Welcome Party",
				"Meet other international students.", now.plus(Duration.ofDays(7)), 5, "5");
		event("00000000-0000-0000-0000-000000000402", SPORTS, hall, "Futsal Tournament",
				"Teams of five, sign up at the hall.", now.plus(Duration.ofDays(14)), 3, "0");
		event("00000000-0000-0000-0000-000000000403", CULTURE, bar, "Portuguese Movie Night",
				"With English subtitles.", now.plus(Duration.ofDays(30)), 2, "0");
	}

	/**
	 * Synthetic students for "Around the same time as you" (F26). They are not real people and their pictures are
	 * drawings. The demo student is listed too; the acceptance student isn't, so it shows the opt-in.
	 */
	private void people(JdbcClient jdbc) {
		String hash = passwordEncoder.encode(DEMO_PASSWORD);
		UUID trips = erasmus(1);
		UUID hikes = erasmus(2);
		UUID languageExchange = erasmus(3);
		UUID food = erasmus(4);
		UUID study = erasmus(5);
		profile(jdbc, STUDENT_ID, "SK", "en,sk,es", null, trips, hikes, food, CULTURE);
		person(jdbc, hash, 1, "Sofia Demo", "ES", "es,en,pt", "2026-09-01", trips, hikes, food);
		person(jdbc, hash, 2, "Jonas Demo", "DE", "de,en", "2026-09-03", hikes, SPORTS, trips);
		person(jdbc, hash, 3, "Amelie Demo", "FR", "fr,en,es", "2026-08-30", CULTURE, food);
		person(jdbc, hash, 4, "Luca Demo", "IT", "it,en", "2026-09-01", food, PARTIES);
		person(jdbc, hash, 5, "Zofia Demo", "PL", "pl,en", "2026-09-05", languageExchange, CULTURE);
		person(jdbc, hash, 6, "Daan Demo", "NL", "nl,en,de", "2026-09-07", SPORTS, PARTIES);
		person(jdbc, hash, 7, "Eleni Demo", "GR", "el,en", "2026-08-28", study, trips);
		person(jdbc, hash, 8, "Emre Demo", "TR", "tr,en", "2026-09-04", study, languageExchange);
		// No picture: the website shows their initial.
		person(jdbc, hash, 9, "Astrid Demo", "SE", "sv,en", "2026-09-02", hikes);
		person(jdbc, hash, 10, "Marek Demo", "CZ", "cs,sk,en", "2026-09-06", PARTIES);
	}

	/**
	 * The demo student already has a friend, a request and an invite to answer (F8, F27). The numbers are from the
	 * range Ofcom keeps for fiction, and the Instagram name is Instagram's own, so no real person is contacted.
	 */
	private void friends(JdbcClient jdbc) {
		jdbc.sql("update core.student_profiles set instagram = 'instagram', whatsapp = '+447700900' || right(user_id::text, 3)"
				+ " where user_id between ? and ?").params(demoPerson(1), demoPerson(10)).update();
		String ask = "insert into core.friendships (requester_id, addressee_id, status, message) values (?, ?, ?, ?)"
				+ " on conflict do nothing";
		jdbc.sql(ask).params(demoPerson(2), STUDENT_ID, "ACCEPTED", "Hi! Up for a hike?").update();
		jdbc.sql(ask).params(demoPerson(8), STUDENT_ID, "PENDING",
				"Hi! I just moved here and don't know many people yet. Coffee this week?").update();
	}

	/** Something to reply to on the people cards (F29). Some have two answers, some none. */
	private static void prompts(JdbcClient jdbc) {
		answer(jdbc, STUDENT_ID, 1, "GOAL", "make friends from ten countries");
		answer(jdbc, demoPerson(1), 1, "WEEKEND", "watch the sunset from Jardim do Morro");
		answer(jdbc, demoPerson(1), 2, "FOOD", "tortilla, and yes, with onion");
		answer(jdbc, demoPerson(2), 1, "ASK_ME", "the worst hostel I ever slept in");
		answer(jdbc, demoPerson(3), 1, "ASK_ME", "pastéis de nata. I have tried 14 places");
		answer(jdbc, demoPerson(4), 1, "TEACH_ME", "to surf without falling");
		answer(jdbc, demoPerson(7), 1, "COMPANY", "a weekend in the Douro valley");
		answer(jdbc, demoPerson(9), 1, "GOAL", "order everything in Portuguese");
	}

	private static void answer(JdbcClient jdbc, UUID user, int position, String prompt, String answer) {
		jdbc.sql("""
				insert into core.student_prompts (user_id, prompt, answer, position) values (?, ?, ?, ?) on conflict do nothing
				""").params(user, prompt, answer, position).update();
	}

	/** The demo student has a chat with Jonas, and Daan waits for an answer (F28). */
	private void chats(JdbcClient jdbc) {
		UUID jonas = demoPerson(2);
		UUID daan = demoPerson(6);
		jdbc.sql("""
				insert into core.friendships (requester_id, addressee_id, status) values (?, ?, 'ACCEPTED') on conflict do nothing
				""").params(daan, STUDENT_ID).update();
		// A database from before this version already has the hi, copied by the migration.
		jdbc.sql("delete from core.messages where sender_id = ? and recipient_id = ?").params(jonas, STUDENT_ID).update();
		message(jdbc, 30, jonas, STUDENT_ID, "Hi! Up for a hike?", null);
		message(jdbc, 29, STUDENT_ID, jonas, "Hi Jonas! Yes, I love hiking. Where do you usually go?", null);
		message(jdbc, 28, jonas, STUDENT_ID, "Gerês is amazing, but it needs a full day. Do you play futsal too? We need one more.",
				"00000000-0000-0000-0000-000000000402");
		message(jdbc, 5, STUDENT_ID, jonas, "I'm not very good, but why not :)", null);
		message(jdbc, 2, daan, STUDENT_ID, "Hey! I found a great coffee place near Casa da Música. Want to come along?", null);
	}

	/** Only between friends: on a shared database someone may have ended the friendship. */
	private static void message(JdbcClient jdbc, int hoursAgo, UUID from, UUID to, String text, String event) {
		jdbc.sql("""
				insert into core.messages (id, sender_id, recipient_id, body, event_id, sent_at, read_at)
				select gen_random_uuid(), :from, :to, :text, (select id from core.events where id = cast(:event as uuid)),
					now() - make_interval(hours => :hours), case when :hours > 2 then now() end
				from core.friendships where status = 'ACCEPTED'
					and ((requester_id = :from and addressee_id = :to) or (requester_id = :to and addressee_id = :from))
				""").param("hours", hoursAgo).param("from", from).param("to", to).param("text", text).param("event", event)
				.update();
	}

	private static UUID demoPerson(int number) {
		return UUID.fromString("00000000-0000-0000-0000-0000000006%02d".formatted(number));
	}

	private static UUID erasmus(int number) {
		return UUID.fromString("6a0c1f2e-0001-4c5e-9b1a-00000000000" + number);
	}

	private void person(JdbcClient jdbc, String hash, int number, String name, String country, String languages,
			String arrival, UUID... interests) {
		UUID id = demoPerson(number);
		String email = name.toLowerCase(Locale.ROOT).replace(" demo", ".demo") + "@uni-demo.pt";
		users.save(new User(id, name, email, hash, Role.STUDENT, null, AccountStatus.ACTIVE, LocalDate.parse(arrival),
				LocalDate.of(2027, 7, 31)));
		profile(jdbc, id, country, languages, picture(number), interests);
	}

	private static void profile(JdbcClient jdbc, UUID id, String country, String languages, byte[] photo,
			UUID... interests) {
		jdbc.sql("""
				insert into core.student_profiles (user_id, home_country, languages, discoverable, photo)
				values (?, ?, ?, true, cast(? as bytea)) on conflict (user_id) do nothing
				""").params(id, country, languages.split(","), photo).update();
		for (UUID interest : interests) {
			jdbc.sql("insert into core.student_interests (user_id, category_id) values (?, ?) on conflict do nothing")
					.params(id, interest).update();
		}
	}

	private static byte[] picture(int number) {
		try (InputStream file = DemoData.class.getResourceAsStream("/demo-people/" + number + ".jpg")) {
			return file == null ? null : file.readAllBytes();
		} catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
	}

	private void event(String id, UUID category, Place place, String title, String description, Instant startsAt,
			int hours, String price) {
		events.save(new Event(UUID.fromString(id), ORGANISER_ID, category, place, title, description, startsAt,
				startsAt.plus(Duration.ofHours(hours)), new BigDecimal(price), null, EventStatus.PUBLISHED));
	}

}
