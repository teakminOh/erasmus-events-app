create table core.hidden_events (
    user_id uuid not null references core.users on delete cascade,
    event_id uuid not null references core.events on delete cascade,
    hidden_at timestamptz not null default now(),
    primary key (user_id, event_id)
);

grant select, insert, delete on core.hidden_events to core_api;
