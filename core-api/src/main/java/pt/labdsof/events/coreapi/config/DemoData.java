package pt.labdsof.events.coreapi.config;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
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
		if (jdbc != null) {
			// Concurrent test-service starts must either seed the whole fixture or skip it.
			int inserted = jdbc.sql("insert into core.demo_seed (version) values (1) on conflict do nothing").update();
			if (inserted == 0) {
				return;
			}
		}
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

	private void event(String id, UUID category, Place place, String title, String description, Instant startsAt,
			int hours, String price) {
		events.save(new Event(UUID.fromString(id), ORGANISER_ID, category, place, title, description, startsAt,
				startsAt.plus(Duration.ofHours(hours)), new BigDecimal(price), null, EventStatus.PUBLISHED));
	}

}
