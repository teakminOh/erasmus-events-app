package pt.labdsof.events.coreapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.AccountStatus;
import pt.labdsof.events.coreapi.domain.Category;
import pt.labdsof.events.coreapi.domain.CurrentUser;
import pt.labdsof.events.coreapi.domain.Event;
import pt.labdsof.events.coreapi.domain.EventKind;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.Participant;
import pt.labdsof.events.coreapi.domain.EventStatus;
import pt.labdsof.events.coreapi.domain.Place;
import pt.labdsof.events.coreapi.domain.Role;
import pt.labdsof.events.coreapi.domain.User;
import pt.labdsof.events.coreapi.service.EventService.EventDetails;
import pt.labdsof.events.coreapi.domain.EventView;
import pt.labdsof.events.coreapi.domain.FeedFilter;
import pt.labdsof.events.coreapi.store.InMemoryStores;

/** Business rules 2, 5, 6 and 9 and the feed (F4, F5), with a fixed clock. */
class EventServiceTest {

	private static final Instant NOW = Instant.parse("2026-10-28T12:00:00Z");
	private static final Place BAR = new Place("Student Union Bar", "Building A");

	private final CurrentUser student = new CurrentUser(UUID.randomUUID(), Role.STUDENT);
	private final CurrentUser organiser = new CurrentUser(UUID.randomUUID(), Role.ORGANISER);
	private final CurrentUser otherOrganiser = new CurrentUser(UUID.randomUUID(), Role.ORGANISER);
	private final UUID parties = UUID.randomUUID();
	private final UUID suggested = UUID.randomUUID();

	private InMemoryStores.Events events;
	private InMemoryStores.Subscriptions subscriptions;
	private EventService service;

	@BeforeEach
	void setUp() {
		InMemoryStores.Categories categories = new InMemoryStores.Categories();
		subscriptions = new InMemoryStores.Subscriptions();
		events = new InMemoryStores.Events(categories, subscriptions);
		categories.save(new Category(parties, "Parties", true));
		categories.save(new Category(suggested, "Board games", false));
		users = new InMemoryStores.Users(categories);
		Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
		service = new EventService(events, categories, subscriptions, users, new AttemptLimiter(clock), clock);
	}

	// ---------- limits (T13) ----------

	@Test
	void aStudentCanOnlyPostSoManyPlansADay() {
		for (int i = 0; i < EventService.PLANS_PER_DAY; i++) {
			service.create(student, details("Plan " + i, inDays(3), "0"));
		}
		assertThatThrownBy(() -> service.create(student, details("One more", inDays(3), "0")))
			.isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo("TOO_MANY_ATTEMPTS"));
		assertThat(service.create(organiser, details("Party", inDays(3), "0"))).isNotNull();
	}

	@Test
	void anEventCanOnlyBeMovedSoOftenADayButOtherChangesAreFree() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		for (int i = 0; i < EventService.MOVES_PER_DAY; i++) {
			service.update(organiser, id, details("Party", inDays(4 + i), "0"));
		}
		Instant last = inDays(3 + EventService.MOVES_PER_DAY);
		assertThatThrownBy(() -> service.update(organiser, id, details("Party", inDays(3), "0")))
			.isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo("TOO_MANY_ATTEMPTS"));
		assertThat(service.update(organiser, id, details("Big party", last, "0")).event().title()).isEqualTo("Big party");
	}


	private InMemoryStores.Users users;

	// ---------- organisation name (rule 4) ----------

	@Test
	void theOrganisersAssociationIsShownOnTheirEventsInTheFeedAndOnTheEventPage() {
		users.save(new User(organiser.id(), "Ana", "ana@isep.ipp.pt", "hash", Role.ORGANISER,
				"Erasmus Student Network", AccountStatus.ACTIVE, null, null));
		UUID id = service.create(organiser, details("Welcome Party", inDays(3), "0")).event().id();

		assertThat(service.get(student, id).organisationName()).isEqualTo("Erasmus Student Network");
		assertThat(service.feed(student, FeedFilter.NONE, null, 20).items())
			.extracting(EventView::organisationName).containsExactly("Erasmus Student Network");
	}

	@Test
	void anOrganiserWithoutAnAssociationPublishesAsThemselves() {
		users.save(new User(organiser.id(), "Ana", "ana@isep.ipp.pt", "hash", Role.ORGANISER, null,
				AccountStatus.ACTIVE, null, null));
		UUID id = service.create(organiser, details("Board game night", inDays(3), "0")).event().id();

		assertThat(service.get(student, id).organisationName()).isNull();
	}

	// ---------- create (rules 2 and 5) ----------

	@Test
	void anOrganiserCreatesAPublishedEvent() {
		EventView created = service.create(organiser, details("Welcome Party", inDays(3), "5.00"));

		assertThat(created.event().status()).isEqualTo(EventStatus.PUBLISHED);
		assertThat(created.event().organiserId()).isEqualTo(organiser.id());
		assertThat(created.categoryName()).isEqualTo("Parties");
		assertThat(created.goingCount()).isZero();
	}

	@Test
	void aStudentPostsAPlanAndAnOrganiserAnOfficialEvent() {
		users.save(new User(student.id(), "Inês Costa", "ines@isep.ipp.pt", "hash", Role.STUDENT, null,
				AccountStatus.ACTIVE, null, null));
		EventView plan = service.create(student, details("Hike to Peneda-Gerês", inDays(3), "0"));
		assertThat(plan.event().kind()).isEqualTo(EventKind.PLAN);
		assertThat(plan.hostName()).isEqualTo("Inês");
		assertThat(plan.organisationName()).isNull();

		assertThat(service.create(organiser, details("Welcome Party", inDays(3), "0")).event().kind())
			.isEqualTo(EventKind.OFFICIAL);
	}

	// ---------- places and waitlist (F21) ----------

	private UUID planWithPlaces(int places) {
		EventDetails details = details("Algarve this weekend", inDays(3), "0");
		return service.create(student, new EventDetails(details.title(), details.description(), details.startsAt(),
				details.endsAt(), details.place(), details.categoryId(), details.price(), null, places)).event().id();
	}

	private static CurrentUser anotherStudent() {
		return new CurrentUser(UUID.randomUUID(), Role.STUDENT);
	}

	@Test
	void studentsJoinUntilThePlacesAreTakenThenWaitInOrder() {
		UUID plan = planWithPlaces(2);
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		CurrentUser carla = anotherStudent();
		CurrentUser dan = anotherStudent();

		assertThat(service.subscribe(ana, plan).subscribed()).isTrue();
		assertThat(service.subscribe(ben, plan).subscribed()).isTrue();
		EventView third = service.subscribe(carla, plan);
		assertThat(third.subscribed()).isFalse();
		assertThat(third.waitlistPosition()).isEqualTo(1);
		EventView fourth = service.subscribe(dan, plan);
		assertThat(fourth.waitlistPosition()).isEqualTo(2);
		assertThat(fourth.goingCount()).isEqualTo(2);
		assertThat(fourth.waitlistCount()).isEqualTo(2);
		assertError(() -> service.subscribe(carla, plan), HttpStatus.CONFLICT, "ALREADY_SUBSCRIBED");
	}

	@Test
	void aFreedPlaceGoesToTheFirstStudentOnTheWaitlist() {
		UUID plan = planWithPlaces(1);
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		CurrentUser carla = anotherStudent();
		service.subscribe(ana, plan);
		service.subscribe(ben, plan);
		service.subscribe(carla, plan);

		service.unsubscribe(ana, plan);

		assertThat(subscriptions.promoted()).containsExactly(ben.id());
		assertThat(service.get(ben, plan).subscribed()).isTrue();
		assertThat(service.get(carla, plan).waitlistPosition()).isEqualTo(1);
		assertThat(service.get(carla, plan).goingCount()).isEqualTo(1);
	}

	@Test
	void leavingTheWaitlistMovesNobodyUp() {
		UUID plan = planWithPlaces(1);
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		service.subscribe(ana, plan);
		service.subscribe(ben, plan);

		EventView left = service.unsubscribe(ben, plan);

		assertThat(left.waitlistPosition()).isNull();
		assertThat(left.waitlistCount()).isZero();
		assertThat(subscriptions.promoted()).isEmpty();
		assertThat(service.unsubscribe(ben, plan).waitlistCount()).isZero(); // twice does nothing
	}

	@Test
	void moreOrUnlimitedPlacesMoveWaitingStudentsUpButFewerThanGoingIsRefused() {
		UUID plan = planWithPlaces(1);
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		CurrentUser carla = anotherStudent();
		service.subscribe(ana, plan);
		service.subscribe(ben, plan);
		service.subscribe(carla, plan);

		EventView two = service.update(student, plan, capacity(2));
		assertThat(two.goingCount()).isEqualTo(2);
		assertThat(subscriptions.promoted()).containsExactly(ben.id());

		assertError(() -> service.update(student, plan, capacity(1)), HttpStatus.CONFLICT, "CAPACITY_BELOW_GOING");

		EventView unlimited = service.update(student, plan, capacity(0));
		assertThat(unlimited.event().capacity()).isNull();
		assertThat(unlimited.goingCount()).isEqualTo(3);
		assertThat(unlimited.waitlistCount()).isZero();
	}

	@Test
	void anEventHasAtMostFiftyPlaces() {
		assertError(() -> planWithPlaces(51), HttpStatus.BAD_REQUEST, "INVALID_EVENT");
	}

	// ---------- participants and group chat (F22) ----------

	private CurrentUser savedStudent(String name) {
		CurrentUser user = anotherStudent();
		users.save(new User(user.id(), name, user.id() + "@isep.ipp.pt", "hash", Role.STUDENT, null,
				AccountStatus.ACTIVE, null, null));
		return user;
	}

	private UUID planWithChat(String link) {
		EventDetails d = details("Hike to Peneda-Gerês", inDays(3), "0");
		return service.create(student, new EventDetails(d.title(), d.description(), d.startsAt(), d.endsAt(), d.place(),
				d.categoryId(), d.price(), null, null, link)).event().id();
	}

	@Test
	void onlyTheCreatorAndThoseGoingSeeWhoIsGoingAndTheGroupChat() {
		UUID plan = planWithChat(" https://chat.whatsapp.com/AbCdEf123 ");
		CurrentUser zoe = savedStudent("Zoe Martin");
		CurrentUser ana = savedStudent("Ana Silva");
		CurrentUser outsider = savedStudent("Ola");
		service.subscribe(zoe, plan);
		service.subscribe(ana, plan);

		EventView going = service.get(zoe, plan);
		assertThat(going.participants()).extracting(Participant::firstName).containsExactly("Ana", "Zoe");
		assertThat(going.visibleChatLink()).isEqualTo("https://chat.whatsapp.com/AbCdEf123");
		assertThat(service.get(student, plan).participants()).extracting(Participant::firstName)
			.containsExactly("Ana", "Zoe"); // the creator

		EventView notGoing = service.get(outsider, plan);
		assertThat(notGoing.participants()).isNull();
		assertThat(notGoing.visibleChatLink()).isNull();
		assertThat(service.feed(zoe, new FeedFilter(null, null, null, null, null, null), null, 20).items())
			.allSatisfy(row -> assertThat(row.visibleChatLink()).isNull());
	}

	@Test
	void theHostOfAPlanIsNotListedAmongThePeopleGoing() {
		users.save(new User(student.id(), "Pierre Dubois", "pierre@isep.ipp.pt", "hash", Role.STUDENT, null,
				AccountStatus.ACTIVE, null, null));
		UUID plan = planWithChat(null);
		CurrentUser zoe = savedStudent("Zoe Martin");
		service.subscribe(student, plan); // a host who joined their own plan before the web app hid the button
		service.subscribe(zoe, plan);

		EventView view = service.get(student, plan);
		assertThat(view.participants()).extracting(Participant::firstName).containsExactly("Zoe");
		assertThat(view.subscribed()).isTrue(); // so the host can still leave and give the place back
	}

	@Test
	void theGroupChatMustBeAWhatsAppOrTelegramInviteAndCanBeRemoved() {
		assertError(() -> planWithChat("https://evil.example/join"), HttpStatus.BAD_REQUEST, "INVALID_CHAT_LINK");
		assertError(() -> planWithChat("http://chat.whatsapp.com/abc"), HttpStatus.BAD_REQUEST, "INVALID_CHAT_LINK");
		UUID plan = planWithChat("https://t.me/+porto_hikers");

		EventView removed = service.update(student, plan,
				new EventDetails(null, null, null, null, null, null, null, null, null, ""));
		assertThat(removed.event().chatLink()).isNull();
	}

	// ---------- Erasmus profile and filters (F23, F24) ----------

	@Test
	void peopleGoingSeeEachOthersHomeCountry() {
		UUID plan = planWithChat(null);
		CurrentUser ines = savedStudent("Inês");
		users.updateProfile(ines.id(), new MobilityUpdate(null, null, null, "es", List.of("ES", "en", "en")));
		service.subscribe(ines, plan);

		assertThat(users.profile(ines.id()).languages()).containsExactly("en", "es");
		assertThat(service.get(ines, plan).participants()).containsExactly(new Participant("Inês", "ES"));
	}

	@Test
	void anUnknownCountryOrLanguageIsRefused() {
		CurrentUser ines = savedStudent("Inês");
		assertError(() -> users.updateProfile(ines.id(), new MobilityUpdate(null, null, null, "XX", null)),
				HttpStatus.BAD_REQUEST, "INVALID_PROFILE");
		assertError(() -> users.updateProfile(ines.id(), new MobilityUpdate(null, null, null, null, List.of("klingon"))),
				HttpStatus.BAD_REQUEST, "INVALID_PROFILE");
		users.updateProfile(ines.id(), new MobilityUpdate(null, null, null, "PT", null));
		assertThat(users.updateProfile(ines.id(), new MobilityUpdate(null, null, null, "", null)).homeCountry()).isNull();
	}

	@Test
	void myEventsAreWhatTheStudentGoesToWaitsForOrPosted() {
		UUID mine = planWithPlaces(1);
		UUID joined = service.create(organiser, details("Welcome Party", inDays(4), "0")).event().id();
		service.create(organiser, details("Not mine", inDays(4), "0"));
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		service.subscribe(ana, mine);
		service.subscribe(ben, mine);
		service.subscribe(ben, joined);
		// Hiding it only takes it out of the feed.
		service.setHidden(ben, joined, true);

		FeedFilter filter = new FeedFilter(null, null, null, null, null, null, null, false, true);
		assertThat(titles(service.feed(student, filter, null, 20))).containsExactly("Algarve this weekend");
		assertThat(titles(service.feed(ana, filter, null, 20))).containsExactly("Algarve this weekend");
		assertThat(titles(service.feed(ben, filter, null, 20))).containsExactly("Algarve this weekend", "Welcome Party");
		assertThat(titles(service.feed(ben, FeedFilter.NONE, null, 20))).doesNotContain("Welcome Party");
	}

	@Test
	void aCancelledEventStaysInMyEventsAndARemovedOneDoesNot() {
		UUID cancelled = planWithPlaces(1);
		UUID removed = service.create(organiser, details("Fake party", inDays(4), "0")).event().id();
		CurrentUser ana = anotherStudent();
		CurrentUser ben = anotherStudent();
		service.subscribe(ana, cancelled);
		service.subscribe(ben, cancelled);
		service.subscribe(ana, removed);
		service.cancel(student, cancelled);
		Event fake = events.findById(removed).orElseThrow();
		events.save(new Event(fake.id(), fake.organiserId(), fake.categoryId(), fake.place(), fake.title(),
				fake.description(), fake.startsAt(), fake.endsAt(), fake.price(), fake.ticketLink(), EventStatus.REMOVED,
				null, fake.kind(), fake.capacity(), fake.chatLink()));

		FeedFilter filter = new FeedFilter(null, null, null, null, null, null, null, false, true);
		for (CurrentUser who : List.of(student, ana, ben)) {
			assertThat(service.feed(who, filter, null, 20).items()).extracting(view -> view.event().status())
					.containsExactly(EventStatus.CANCELLED);
		}
		assertThat(titles(service.feed(ana, FeedFilter.NONE, null, 20))).isEmpty();
		service.unsubscribe(ana, cancelled);
		assertThat(titles(service.feed(ana, filter, null, 20))).isEmpty();
	}

	@Test
	void nobodyLosesTheirOwnEventByHidingIt() {
		UUID own = service.create(organiser, details("Welcome Party", inDays(4), "0")).event().id();
		service.setHidden(organiser, own, true);
		service.setHidden(student, own, true);
		assertThat(titles(service.feed(organiser, FeedFilter.NONE, null, 20))).containsExactly("Welcome Party");
		assertThat(titles(service.feed(student, FeedFilter.NONE, null, 20))).isEmpty();
	}

	@Test
	void theFeedShowsOnlyPlansOrOnlyOfficialEvents() {
		service.create(student, details("Algarve this weekend", inDays(3), "0"));
		service.create(organiser, details("Welcome Party", inDays(4), "0"));

		assertThat(titles(service.feed(student, new FeedFilter(null, null, null, null, null, null, EventKind.PLAN),
				null, 20))).containsExactly("Algarve this weekend");
		assertThat(titles(service.feed(student, new FeedFilter(null, null, null, null, null, null, EventKind.OFFICIAL),
				null, 20))).containsExactly("Welcome Party");
	}

	@Test
	void onlyDuringMyStayLeavesOutEventsAfterTheDepartureDay() {
		users.save(new User(student.id(), "Inês", "ines@isep.ipp.pt", "hash", Role.STUDENT, null,
				AccountStatus.ACTIVE, java.time.LocalDate.of(2026, 10, 1), java.time.LocalDate.of(2026, 11, 2)));
		service.create(organiser, details("On the departure day", Instant.parse("2026-11-02T19:00:00Z"), "0"));
		service.create(organiser, details("After I leave", Instant.parse("2026-11-03T10:00:00Z"), "0"));

		assertThat(titles(service.feed(student, FeedFilter.NONE, true, null, 20))).containsExactly("On the departure day");
		assertThat(titles(service.feed(student, FeedFilter.NONE, false, null, 20)))
			.containsExactly("On the departure day", "After I leave");
		// An organiser has no stay dates, so the filter changes nothing.
		users.save(new User(organiser.id(), "Rui", "rui@isep.ipp.pt", "hash", Role.ORGANISER, null,
				AccountStatus.ACTIVE, null, null));
		assertThat(titles(service.feed(organiser, FeedFilter.NONE, true, null, 20))).hasSize(2);
	}

	private static EventDetails capacity(int places) {
		return new EventDetails(null, null, null, null, null, null, null, null, places);
	}

	@Test
	void aModeratorCannotCreateEvents() {
		CurrentUser moderator = new CurrentUser(UUID.randomUUID(), Role.MODERATOR);
		assertError(() -> service.create(moderator, details("Party", inDays(3), "0")), HttpStatus.FORBIDDEN,
				"CANNOT_CREATE_EVENTS");
	}

	@Test
	void theEndMustBeAfterTheStart() {
		EventDetails d = new EventDetails("Party", null, inDays(3), inDays(3).minusSeconds(60), BAR, parties,
				BigDecimal.ZERO, null);

		assertError(() -> service.create(organiser, d), HttpStatus.BAD_REQUEST, "INVALID_EVENT");
	}

	@Test
	void thePriceCannotBeNegative() {
		assertError(() -> service.create(organiser, details("Party", inDays(3), "-1")), HttpStatus.BAD_REQUEST,
				"INVALID_EVENT");
	}

	@Test
	void theCategoryMustBeApproved() {
		EventDetails d = new EventDetails("Games night", null, inDays(3), inDays(3).plusSeconds(3600), BAR,
				suggested, BigDecimal.ZERO, null);

		assertError(() -> service.create(organiser, d), HttpStatus.BAD_REQUEST, "INVALID_EVENT");
	}

	@Test
	void anEventCannotStartInThePast() {
		assertError(() -> service.create(organiser, details("Party", NOW.minusSeconds(60), "0")),
				HttpStatus.BAD_REQUEST, "INVALID_EVENT");
	}

	@Test
	void theTicketLinkMustBeAnHttpsAddress() {
		for (String link : new String[] { "javascript:alert(1)", "http://tickets.example.com/party" }) {
			EventDetails d = new EventDetails("Party", null, inDays(3), inDays(3).plusSeconds(3600), BAR, parties,
					BigDecimal.ZERO, link);

			assertError(() -> service.create(organiser, d), HttpStatus.BAD_REQUEST, "INVALID_EVENT");
		}
		EventDetails https = new EventDetails("Party", null, inDays(3), inDays(3).plusSeconds(3600), BAR, parties,
				BigDecimal.ZERO, "https://tickets.example.com/party");
		assertThat(service.create(organiser, https).event().ticketLink()).isEqualTo("https://tickets.example.com/party");
	}

	// ---------- update and cancel ----------

	@Test
	void onlyTheEventsOrganiserCanChangeIt() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		EventDetails rename = new EventDetails("Renamed", null, null, null, null, null, null, null);

		assertError(() -> service.update(otherOrganiser, id, rename), HttpStatus.FORBIDDEN, "NOT_EVENT_ORGANISER");
		assertThat(service.update(organiser, id, rename).event().title()).isEqualTo("Renamed");
	}

	@Test
	void aPartialUpdateKeepsTheOtherFields() {
		UUID id = service.create(organiser, details("Party", inDays(3), "5")).event().id();

		Event updated = service
			.update(organiser, id, new EventDetails(null, null, null, null, null, null, new BigDecimal("7.50"), null))
			.event();

		assertThat(updated.title()).isEqualTo("Party");
		assertThat(updated.price()).isEqualByComparingTo("7.50");
	}

	@Test
	void changingTheTimeOrPlaceRecordsWhenItChanged() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		assertThat(service.get(student, id).event().changedAt()).isNull();

		Place hall = new Place("University Sports Hall", "Building C");
		Event moved = service.update(organiser, id, new EventDetails(null, null, null, null, hall, null, null, null)).event();

		assertThat(moved.changedAt()).isEqualTo(NOW);
		assertThat(service.get(student, id).event().changedAt()).isEqualTo(NOW);
	}

	@Test
	void aTitleOrPriceChangeIsNotATimeOrPlaceChange() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();

		Event renamed = service
			.update(organiser, id, new EventDetails("Big Party", "New text", null, null, null, null, BigDecimal.ONE, null))
			.event();

		assertThat(renamed.changedAt()).isNull();
	}

	@Test
	void aCancelledEventCannotBeChangedOrCancelledAgain() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();

		assertThat(service.cancel(organiser, id).event().status()).isEqualTo(EventStatus.CANCELLED);
		assertError(() -> service.cancel(organiser, id), HttpStatus.CONFLICT, "EVENT_NOT_EDITABLE");
	}

	// ---------- subscriptions (rules 6 and 9) ----------

	@Test
	void subscribingCountsTowardsTheGoingCount() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();

		EventView view = service.subscribe(student, id);

		assertThat(view.goingCount()).isEqualTo(1);
		assertThat(view.subscribed()).isTrue();
		assertThat(service.get(organiser, id).subscribed()).isFalse();
	}

	@Test
	void aStudentCanSubscribeOnlyOnce() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		service.subscribe(student, id);

		assertError(() -> service.subscribe(student, id), HttpStatus.CONFLICT, "ALREADY_SUBSCRIBED");
		assertThat(service.get(student, id).goingCount()).isEqualTo(1);
	}

	@Test
	void cannotSubscribeToACancelledEvent() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		service.cancel(organiser, id);

		assertError(() -> service.subscribe(student, id), HttpStatus.CONFLICT, "EVENT_NOT_OPEN");
	}

	@Test
	void cannotSubscribeToAnEventThatHasEnded() {
		Event ended = saved("Yesterday", NOW.minus(Duration.ofDays(1)), EventStatus.PUBLISHED);

		assertError(() -> service.subscribe(student, ended.id()), HttpStatus.CONFLICT, "EVENT_NOT_OPEN");
	}

	@Test
	void unsubscribingIsIdempotent() {
		UUID id = service.create(organiser, details("Party", inDays(3), "0")).event().id();
		service.subscribe(student, id);

		service.unsubscribe(student, id);
		EventView view = service.unsubscribe(student, id);

		assertThat(view.goingCount()).isZero();
		assertThat(view.subscribed()).isFalse();
	}

	// ---------- feed (F4, F5) ----------

	@Test
	void theFeedShowsOnlyActiveEventsInDateOrder() {
		saved("Later", inDays(10), EventStatus.PUBLISHED);
		saved("Sooner", inDays(2), EventStatus.PUBLISHED);
		saved("Cancelled", inDays(3), EventStatus.CANCELLED);
		saved("Removed", inDays(4), EventStatus.REMOVED);
		saved("Ended", NOW.minus(Duration.ofDays(2)), EventStatus.PUBLISHED);

		assertThat(titles(service.feed(student, FeedFilter.NONE, null, 20))).containsExactly("Sooner", "Later");
	}

	@Test
	void aPageSizeOutsideOneToAHundredIsRefused() {
		for (int limit : new int[] { 0, -1, Integer.MIN_VALUE, EventService.MAX_PAGE_SIZE + 1, Integer.MAX_VALUE }) {
			assertError(() -> service.feed(student, FeedFilter.NONE, null, limit), HttpStatus.BAD_REQUEST, "INVALID_INPUT");
		}
		assertThat(service.feed(student, FeedFilter.NONE, null, EventService.MAX_PAGE_SIZE).items()).isEmpty();
	}

	@Test
	void theFeedIsPaginatedWithACursor() {
		saved("A", inDays(1), EventStatus.PUBLISHED);
		saved("B", inDays(2), EventStatus.PUBLISHED);
		saved("C", inDays(3), EventStatus.PUBLISHED);

		EventService.Page first = service.feed(student, FeedFilter.NONE, null, 2);
		EventService.Page second = service.feed(student, FeedFilter.NONE, first.nextCursor(), 2);

		assertThat(titles(first)).containsExactly("A", "B");
		assertThat(titles(second)).containsExactly("C");
		assertThat(second.nextCursor()).isNull();
	}

	@Test
	void aPageKeepsItsOwnUnmodifiableCopyOfTheItems() {
		EventView party = service.create(organiser, details("Welcome Party", inDays(3), "0"));
		java.util.List<EventView> source = new java.util.ArrayList<>(java.util.List.of(party));

		EventService.Page page = new EventService.Page(source, null);
		source.clear();

		assertThat(page.items()).containsExactly(party);
		assertThatThrownBy(() -> page.items().clear()).isInstanceOf(UnsupportedOperationException.class);
	}

	@Test
	void theFeedFiltersByPriceDateAndPlace() {
		service.create(organiser, details("Free party", inDays(2), "0"));
		service.create(organiser, details("Paid party", inDays(2), "10"));
		service.create(organiser, details("Far away party", inDays(20), "0"));

		FeedFilter freeThisWeek = new FeedFilter(List.of(), null, "union", NOW, inDays(7), BigDecimal.ZERO);

		assertThat(titles(service.feed(student, freeThisWeek, null, 20))).containsExactly("Free party");
	}

	@Test
	void removedEventsAreNotFound() {
		Event removed = saved("Removed", inDays(3), EventStatus.REMOVED);

		assertError(() -> service.get(student, removed.id()), HttpStatus.NOT_FOUND, "NOT_FOUND");
	}

	// ---------- helpers ----------

	private static Instant inDays(int days) {
		return NOW.plus(Duration.ofDays(days));
	}

	private EventDetails details(String title, Instant startsAt, String price) {
		return new EventDetails(title, "", startsAt, startsAt.plus(Duration.ofHours(3)), BAR, parties,
				new BigDecimal(price), null);
	}

	/** Saves an event directly, for states that the service would not allow to create (ended, removed). */
	private Event saved(String title, Instant startsAt, EventStatus status) {
		Event event = new Event(UUID.randomUUID(), organiser.id(), parties, BAR, title, "", startsAt,
				startsAt.plus(Duration.ofHours(3)), BigDecimal.ZERO, null, status);
		events.save(event);
		return event;
	}

	private static java.util.List<String> titles(EventService.Page page) {
		return page.items().stream().map(v -> v.event().title()).toList();
	}

	private static void assertError(Runnable action, HttpStatus status, String code) {
		assertThatThrownBy(action::run).isInstanceOfSatisfying(ApiException.class, ex -> {
			assertThat(ex.status()).isEqualTo(status);
			assertThat(ex.code()).isEqualTo(code);
		});
	}

}
