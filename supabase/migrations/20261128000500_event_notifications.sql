create role notify_subscribers nologin;
grant usage on schema core to notify_subscribers;

create table core.outbox (
    id uuid primary key default gen_random_uuid(),
    type text not null,
    recipient_id uuid not null references core.users,
    payload jsonb not null,
    status text not null default 'PENDING' check (status in ('PENDING','SENT','FAILED','SKIPPED')),
    attempts integer not null default 0 check (attempts between 0 and 3),
    created_at timestamptz not null default now(),
    next_attempt_at timestamptz not null default now(),
    first_attempt_at timestamptz,
    processed_at timestamptz
);
create index outbox_due on core.outbox(next_attempt_at, id) where status = 'PENDING';
alter table core.outbox enable row level security;
grant insert (type, recipient_id, payload) on core.outbox to core_api;
create policy publish_work on core.outbox for insert to core_api with check (true);
grant select on core.outbox to notify_subscribers;
grant update (status, attempts, next_attempt_at, first_attempt_at, processed_at) on core.outbox to notify_subscribers;
create policy read_notifications on core.outbox for select to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED'));
create policy deliver_notifications on core.outbox for update to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED'));

create view core.v_email_recipient as
select u.id as user_id, u.school_email as email from core.users u
where u.status = 'ACTIVE' and exists (
    select from core.outbox o where o.recipient_id = u.id and o.status = 'PENDING'
        and o.type in ('EVENT_CHANGED','EVENT_CANCELLED')
);
grant select on core.v_email_recipient to notify_subscribers;

-- The trigger runs with the writer's restricted grants. Event and jobs commit together.
create function core.enqueue_event_notifications() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare
    kind text;
    body jsonb;
begin
    if old.status <> 'PUBLISHED' then return null; end if;
    body := jsonb_build_object('v', 1, 'eventId', new.id, 'title', new.title);
    if new.status = 'CANCELLED' then
        kind := 'EVENT_CANCELLED';
    elsif new.status = 'PUBLISHED' then
        kind := 'EVENT_CHANGED';
        if (old.starts_at, old.ends_at) is distinct from (new.starts_at, new.ends_at) then
            body := body || jsonb_build_object('startsAt', new.starts_at, 'endsAt', new.ends_at);
        end if;
        if (old.place_name, old.place_address) is distinct from (new.place_name, new.place_address) then
            body := body || jsonb_build_object('place', concat_ws(', ', new.place_name, nullif(new.place_address, '')));
        end if;
        if not (body ? 'startsAt' or body ? 'place') then return null; end if;
    else
        return null;
    end if;
    insert into core.outbox (type, recipient_id, payload)
        select kind, s.user_id, body from core.subscriptions s where s.event_id = new.id;
    return null;
end $$;
revoke all on function core.enqueue_event_notifications() from public;
grant execute on function core.enqueue_event_notifications() to core_api;
create trigger notify_event_subscribers after update on core.events
for each row execute function core.enqueue_event_notifications();
