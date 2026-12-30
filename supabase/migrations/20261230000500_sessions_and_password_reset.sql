-- Staying signed in and password reset (F31, ADR-022).
-- Every token carries the version it was made with. Raising it signs the user out everywhere.
alter table core.users add column session_version integer not null default 0;

-- One current token per user, like core.email_verification_tokens. Only its hash is stored, and using it deletes it.
create table core.password_reset_tokens (
    user_id uuid primary key references core.users on delete cascade,
    token_hash bytea not null unique check (octet_length(token_hash) = 32),
    expires_at timestamptz not null
);
grant select, insert, update, delete on core.password_reset_tokens to core_api;
