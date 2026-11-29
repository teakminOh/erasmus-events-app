create table core.universities (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    email_domain text not null unique,
    check (email_domain <> '' and email_domain = lower(btrim(email_domain)))
);

insert into core.universities (name, email_domain)
values ('Instituto Superior de Engenharia do Porto', 'isep.ipp.pt');

-- Existing demo accounts predate registration and have no host-university record.
alter table core.users add column university_id uuid references core.universities;

-- One current token per user. Resend replaces it. Verification consumes a matching,
-- unexpired digest with DELETE ... RETURNING in the account-activation transaction.
create table core.email_verification_tokens (
    user_id uuid primary key references core.users on delete cascade,
    token_hash bytea not null unique check (octet_length(token_hash) = 32),
    expires_at timestamptz not null
);

create table core.student_interests (
    user_id uuid not null references core.users on delete cascade,
    category_id uuid not null references core.categories,
    primary key (user_id, category_id)
);

grant select on core.universities to core_api;
grant select, insert, update, delete on core.email_verification_tokens to core_api;
grant select, insert, delete on core.student_interests to core_api;
