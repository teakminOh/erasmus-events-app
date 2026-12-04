-- Places and waitlist (F21). A plan or event can limit how many students go; null means unlimited.
-- The waitlist is its own table: core.subscriptions keeps meaning "going" for the count, the change emails
-- and the recommendation views.
alter table core.events add column capacity integer check (capacity between 1 and 50);

create table core.waitlist (
    event_id uuid not null references core.events,
    user_id uuid not null references core.users,
    joined_at timestamptz not null default now(),
    primary key (event_id, user_id)
);
create index waitlist_order on core.waitlist (event_id, joined_at, user_id);
grant select, insert, delete on core.waitlist to core_api;

-- The Core API queues WAITLIST_PROMOTED in the same transaction that moves a student up.
-- The notifier may read and deliver that type too.
drop policy read_notifications on core.outbox;
drop policy deliver_notifications on core.outbox;
create policy read_notifications on core.outbox for select to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED'));
create policy deliver_notifications on core.outbox for update to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED'));

create or replace view core.v_email_recipient as
select u.id as user_id, u.school_email as email from core.users u
where u.status = 'ACTIVE' and exists (
    select from core.outbox o where o.recipient_id = u.id and o.status = 'PENDING'
        and o.type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED')
);

-- A cancellation also tells the students waiting for a place. Time and place changes go to those going.
create or replace function core.enqueue_event_notifications() returns trigger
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
    if kind = 'EVENT_CANCELLED' then
        insert into core.outbox (type, recipient_id, payload)
            select kind, w.user_id, body from core.waitlist w where w.event_id = new.id;
    end if;
    return null;
end $$;
