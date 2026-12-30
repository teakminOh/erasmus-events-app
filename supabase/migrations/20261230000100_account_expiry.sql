-- Account expiry (F18, #17, rule 19, ADR-012). The expire-accounts function reads who is due, queues the reminders and
-- asks the Core API to delete the accounts. It has no access to names, emails or any table in core.
create role expire_accounts nologin;
grant usage on schema core, ai to expire_accounts;

-- Changing the departure date moves the expiry date with it. Only students have a stay they can change. The demo
-- accounts are shared and can't be deleted, and nobody reads their email.
create view core.v_account_expiry as
select id as user_id, departure_date, departure_date + 30 as expires_on
from core.users
where role = 'STUDENT' and status <> 'DELETED' and departure_date is not null
    and school_email not like '%@uni-demo.pt';
grant select on core.v_account_expiry to expire_accounts;

-- The last reminder of each student. It counts only for the departure date it was about.
create table ai.expiry_reminders (
    user_id uuid primary key references core.users,
    departure_date date not null,
    delete_after date not null,
    created_at timestamptz not null default now()
);
grant select, insert, update on ai.expiry_reminders to expire_accounts;
-- Deleting the account deletes its reminder too (rule 18).
grant select, delete on ai.expiry_reminders to core_api;

-- The accounts to delete now. Nobody is deleted without a reminder at least 7 days before, also when a nightly run
-- was missed or a date in the past was entered. The Core API checks this again before it deletes.
create view ai.v_expired_accounts as
select e.user_id
from core.v_account_expiry e
join ai.expiry_reminders r on r.user_id = e.user_id and r.departure_date = e.departure_date
where r.delete_after < (now() at time zone 'Europe/Lisbon')::date;
grant select on ai.v_expired_accounts to expire_accounts, core_api;

-- The reminder goes through the outbox, so notify-subscribers delivers and retries it like the other emails.
grant insert (type, recipient_id, payload) on core.outbox to expire_accounts;
create policy queue_reminders on core.outbox for insert to expire_accounts with check (type = 'ACCOUNT_EXPIRING');
drop policy read_notifications on core.outbox;
drop policy deliver_notifications on core.outbox;
create policy read_notifications on core.outbox for select to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING'));
create policy deliver_notifications on core.outbox for update to notify_subscribers
    using (type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING'));
create or replace view core.v_email_recipient as
select u.id as user_id, u.school_email as email from core.users u
where u.status = 'ACTIVE' and exists (
    select from core.outbox o where o.recipient_id = u.id and o.status = 'PENDING'
        and o.type in ('EVENT_CHANGED','EVENT_CANCELLED','WAITLIST_PROMOTED','ACCOUNT_EXPIRING')
);
