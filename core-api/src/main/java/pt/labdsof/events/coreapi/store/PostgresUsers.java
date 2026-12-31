package pt.labdsof.events.coreapi.store;

import java.util.Collection;
import java.util.UUID;
import java.util.Optional;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import pt.labdsof.events.coreapi.common.ApiException;
import pt.labdsof.events.coreapi.domain.MobilityUpdate;
import pt.labdsof.events.coreapi.domain.Participant;
import pt.labdsof.events.coreapi.domain.Person;
import pt.labdsof.events.coreapi.domain.Prompt;
import pt.labdsof.events.coreapi.domain.StudentProfile;
import pt.labdsof.events.coreapi.domain.User;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
class PostgresUsers implements UserStore {

	private final JdbcClient jdbc;

	PostgresUsers(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Optional<User> findById(UUID id) {
		return jdbc.sql("select * from core.users where id = ?").param(id).query(User.class).optional();
	}

	@Override
	public Map<UUID, User> findByIds(Collection<UUID> ids) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		return jdbc.sql("select * from core.users where id = any(?)").param(ids.toArray(UUID[]::new)).query(User.class)
				.list().stream().collect(Collectors.toMap(User::id, user -> user));
	}

	@Override
	public List<Participant> participants(Collection<UUID> ids) {
		return jdbc.sql("""
				select u.name, p.home_country from core.users u left join core.student_profiles p on p.user_id = u.id
				where u.id = any(?)
				""").param(ids.toArray(UUID[]::new)).query((rs, row) -> new Participant(Person.firstName(rs.getString("name")),
						rs.getString("home_country"))).list();
	}

	@Override
	public Optional<User> findByEmail(String email) {
		return jdbc.sql("select * from core.users where lower(school_email) = lower(?)")
				.param(email).query(User.class).optional();
	}

	@Override
	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	public StudentProfile profile(UUID id) {
		User user = findById(id).orElseThrow(() -> ApiException.notFound("User"));
		return withInterests(user);
	}

	private StudentProfile withInterests(User user) {
		List<UUID> interests = jdbc.sql("select category_id from core.student_interests where user_id = ?")
				.param(user.id()).query(UUID.class).list().stream().sorted().toList();
		// F23: optional, so a student without a row has no home country and no languages.
		Erasmus erasmus = jdbc.sql("""
				select home_country, languages, discoverable, instagram, whatsapp
				from core.student_profiles where user_id = ?
				""")
				.param(user.id()).query((rs, row) -> new Erasmus(rs.getString("home_country"),
						List.of((String[]) rs.getArray("languages").getArray()), rs.getBoolean("discoverable"),
						rs.getString("instagram"), rs.getString("whatsapp")))
				.optional().orElse(new Erasmus(null, List.of(), false, null, null));
		boolean personalised = jdbc.sql("select personalisation_enabled from core.users where id = ?")
				.param(user.id()).query(Boolean.class).single();
		List<Prompt> prompts = jdbc.sql("select " + PromptSql.of("u.id") + " from core.users u where u.id = ?")
				.param(user.id()).query((rs, row) -> PromptSql.read(rs)).single();
		return StudentProfile.of(user, interests, erasmus.homeCountry(), erasmus.languages(), personalised,
				erasmus.discoverable(), erasmus.instagram(), erasmus.whatsapp(), prompts);
	}

	private record Erasmus(String homeCountry, List<String> languages, boolean discoverable, String instagram,
			String whatsapp) {
	}

	@Override
	@Transactional
	public StudentProfile updateProfile(UUID id, MobilityUpdate changes) {
		User user = jdbc.sql("select * from core.users where id = ? for update")
				.param(id).query(User.class).optional().orElseThrow(() -> ApiException.notFound("User"));
		if (!user.isActive()) {
			throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE", "This account is not active");
		}
		StudentProfile next = changes.apply(withInterests(user));
		if (changes.interests() != null) {
			jdbc.sql("delete from core.student_interests where user_id = ?").param(id).update();
			if (!next.interests().isEmpty()) {
				int added = jdbc.sql("""
						insert into core.student_interests (user_id, category_id)
						select :student, id from core.categories where approved and id in (:ids)
						""").param("student", id).param("ids", next.interests()).update();
				if (added != next.interests().size()) {
					throw MobilityUpdate.invalidInterest();
				}
			}
		}
		if (changes.homeCountry() != null || changes.languages() != null || changes.discoverable() != null
				|| changes.instagram() != null || changes.whatsapp() != null) {
			jdbc.sql("""
					insert into core.student_profiles (user_id, home_country, languages, discoverable, instagram, whatsapp)
					values (?, ?, ?, ?, cast(? as text), cast(? as text))
					on conflict (user_id) do update set home_country = excluded.home_country,
						languages = excluded.languages, discoverable = excluded.discoverable,
						instagram = excluded.instagram, whatsapp = excluded.whatsapp
					""").params(id, next.homeCountry(), next.languages().toArray(String[]::new), next.discoverable(),
							next.instagram(), next.whatsapp())
					.update();
		}
		if (changes.prompts() != null) {
			jdbc.sql("delete from core.student_prompts where user_id = ?").param(id).update();
			for (int i = 0; i < next.prompts().size(); i++) {
				jdbc.sql("insert into core.student_prompts (user_id, prompt, answer, position) values (?, ?, ?, ?)")
						.params(id, next.prompts().get(i).prompt().name(), next.prompts().get(i).answer(), i + 1).update();
			}
		}
		if (changes.arrivalDate() != null || changes.departureDate() != null) {
			jdbc.sql("update core.users set arrival_date = ?, departure_date = ? where id = ?")
					.params(next.arrivalDate(), next.departureDate(), id).update();
		}
		if (changes.personalisationEnabled() != null) {
			jdbc.sql("update core.users set personalisation_enabled = ? where id = ?")
					.params(next.personalisationEnabled(), id).update();
		}
		return next;
	}

	@Override
	public void save(User user) {
		jdbc.sql("""
				insert into core.users (id, name, school_email, password_hash, role, organisation_name,
					status, arrival_date, departure_date) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
				on conflict (id) do update set name = excluded.name, school_email = excluded.school_email,
					password_hash = excluded.password_hash, role = excluded.role,
					organisation_name = excluded.organisation_name, status = excluded.status,
					arrival_date = excluded.arrival_date, departure_date = excluded.departure_date
				""").params(user.id(), user.name(), user.schoolEmail(), user.passwordHash(), user.role().name(),
						user.organisationName(), user.status().name(), user.arrivalDate(), user.departureDate()).update();
	}
}
