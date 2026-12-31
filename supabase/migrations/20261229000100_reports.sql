-- Reports and moderation (F7, #47). A signed-in user reports an event (official or a plan) or a user; a
-- moderator dismisses the report, removes the event or suspends the user. Rule 8: a report targets either an
-- event or a user, never both, and a decided report records the moderator and the date.
create table core.reports (
    id uuid primary key,
    reporter_id uuid not null references core.users,
    event_id uuid references core.events,
    user_id uuid references core.users,
    reason text not null check (reason in ('FAKE','SPAM','OFFENSIVE','OTHER')),
    details text check (char_length(details) <= 500),
    status text not null default 'OPEN' check (status in ('OPEN','DISMISSED','ACTIONED')),
    reviewer_id uuid references core.users,
    created_at timestamptz not null default now(),
    decided_at timestamptz,
    check ((event_id is null) <> (user_id is null)),
    check (user_id is null or user_id <> reporter_id),
    check (decided_at is null or decided_at >= created_at),
    check (
        (status = 'OPEN' and reviewer_id is null and decided_at is null)
        or (status <> 'OPEN' and reviewer_id is not null and decided_at is not null)
    )
);

-- One open report per reporter and target: reporting the same thing twice is refused (409).
create unique index reports_one_open_per_event on core.reports (reporter_id, event_id)
    where status = 'OPEN' and event_id is not null;
create unique index reports_one_open_per_user on core.reports (reporter_id, user_id)
    where status = 'OPEN' and user_id is not null;
-- The moderator queue, oldest first, and the open-report check in core.v_active_events.
create index reports_open on core.reports (created_at, id) where status = 'OPEN';
create index reports_open_event on core.reports (event_id) where status = 'OPEN' and event_id is not null;

grant select, insert, update on core.reports to core_api;

-- Rule 11: an event with an open report is not recommended (Surprise me) or mentioned by the assistant.
-- Same columns in the same order as 20261205000100, so existing readers keep working (ADR-014).
create or replace view core.v_active_events as
select e.id, e.title, e.description, e.category_id, e.starts_at, e.ends_at, e.place_name, e.price,
    c.name as category_name
from core.events e join core.categories c on c.id = e.category_id
where e.status = 'PUBLISHED' and e.ends_at > now()
    and not exists (select from core.reports r where r.event_id = e.id and r.status = 'OPEN');
