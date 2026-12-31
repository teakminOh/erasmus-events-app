-- Event reminders (F30, rule 28): one email the day before, to the students who are going.
-- Existing rows count as joined now.
alter table core.subscriptions
    add column joined_at timestamptz not null default now(),
    add column reminded_for date; -- the day of the event this student was reminded of, so a new day is a new reminder

create index outbox_event_reminders on core.outbox (created_at) where type = 'EVENT_REMINDER';

-- Called by notify-subscribers every minute, before it delivers. It runs with the owner's rights, so the notifier still
-- can't read or change subscriptions, events or users itself.
-- Someone who joined less than a day before the start knows about it already. The email provider's daily limit is shared
-- with sign-up, password reset and the change emails, so there are at most 50 reminders in 24 hours, soonest events first.
-- The demo accounts have no inbox.
create function core.queue_event_reminders() returns integer
language sql security definer set search_path = pg_catalog as $$
    with due as (
        select s.event_id, s.user_id, (e.starts_at at time zone 'Europe/Lisbon')::date as day, jsonb_build_object(
            'v', 1, 'eventId', e.id, 'title', e.title, 'at', e.starts_at, 'where', e.place_name) as payload
        from core.subscriptions s
        join core.events e on e.id = s.event_id
        join core.users u on u.id = s.user_id
        where e.status = 'PUBLISHED'
            and e.starts_at > now() + interval '1 hour' and e.starts_at <= now() + interval '24 hours'
            and s.joined_at <= e.starts_at - interval '24 hours'
            and s.reminded_for is distinct from (e.starts_at at time zone 'Europe/Lisbon')::date
            and u.status = 'ACTIVE' and u.school_email not like '%@uni-demo.pt'
        order by e.starts_at, s.event_id, s.user_id
        limit greatest(0, 50 - (select count(*) from core.outbox o
            where o.type = 'EVENT_REMINDER' and o.created_at > now() - interval '24 hours'))
        for update of s skip locked
    ), marked as (
        update core.subscriptions s set reminded_for = due.day
        from due where s.event_id = due.event_id and s.user_id = due.user_id
        returning s.user_id, due.payload
    ), queued as (
        insert into core.outbox (type, recipient_id, payload)
        select 'EVENT_REMINDER', user_id, payload from marked returning id
    )
    select count(*)::integer from queued
$$;
revoke all on function core.queue_event_reminders() from public;
grant execute on function core.queue_event_reminders() to notify_subscribers;

drop policy read_notifications on core.outbox;
drop policy deliver_notifications on core.outbox;
create policy read_notifications on core.outbox for select to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING','EVENT_REMINDER'));
create policy deliver_notifications on core.outbox for update to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING','EVENT_REMINDER'));
create or replace view core.v_email_recipient as
select u.id as user_id, u.school_email as email from core.users u
where u.status = 'ACTIVE' and exists (
    select from core.outbox o where o.recipient_id = u.id and o.status = 'PENDING'
        and o.type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING','EVENT_REMINDER')
);
