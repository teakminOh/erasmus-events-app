package pt.labdsof.events.coreapi.store;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;

import pt.labdsof.events.coreapi.domain.Prompt;

/** Reads a student's prompts (F29) as one column of a larger query. */
public final class PromptSql {

	private PromptSql() {
	}

	/** The column {@code prompts}: the answers of the user with this id, in their order. */
	public static String of(String userId) {
		return "array(select a.prompt || ':' || a.answer from core.student_prompts a where a.user_id = " + userId
				+ " order by a.position) as prompts";
	}

	public static List<Prompt> read(ResultSet rs) throws SQLException {
		return Arrays.stream((String[]) rs.getArray("prompts").getArray()).map(text -> text.split(":", 2))
				.map(parts -> new Prompt(Prompt.Kind.valueOf(parts[0]), parts[1])).toList();
	}

	/** The answer a message replies to, or null. */
	public static Prompt quote(ResultSet rs) throws SQLException {
		String prompt = rs.getString("quote_prompt");
		return prompt == null ? null : new Prompt(Prompt.Kind.valueOf(prompt), rs.getString("quote_answer"));
	}
}
