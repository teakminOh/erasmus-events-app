package pt.labdsof.events.coreapi.domain;

import jakarta.validation.constraints.NotNull;

/** A student's answer to one of the fixed prompts, such as "Teach me…" (F29, rule 27). The website has the texts. */
public record Prompt(@NotNull Kind prompt, @NotNull String answer) {
	public static final int MAX = 2;
	public static final int MAX_ANSWER = 120;

	public enum Kind { WEEKEND, TEACH_ME, ASK_ME, FOOD, COMPANY, GOAL }
}
