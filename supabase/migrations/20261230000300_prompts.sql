-- Up to two short answers on a student's profile, so others have something to reply to (F29, rule 27). The website
-- has the text of each prompt.
create table core.student_prompts (
    user_id uuid not null references core.users,
    prompt text not null check (prompt in ('WEEKEND','TEACH_ME','ASK_ME','FOOD','COMPANY','GOAL')),
    answer text not null check (char_length(answer) between 1 and 120),
    position smallint not null check (position in (1, 2)),
    primary key (user_id, prompt),
    unique (user_id, position)
);
grant select, insert, delete on core.student_prompts to core_api;

-- The answer a hi replies to, copied when it is sent: the profile can change later. It moves to the chat with the hi.
alter table core.friendships
    add column quote_prompt text,
    add column quote_answer text,
    add constraint friendships_quote check ((quote_prompt is null) = (quote_answer is null));
alter table core.messages
    add column quote_prompt text,
    add column quote_answer text,
    add constraint messages_quote check ((quote_prompt is null) = (quote_answer is null));
