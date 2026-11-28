create schema ai;
revoke all on schema ai from public;
create role surprise_me nologin;
grant usage on schema core, ai to surprise_me;
grant usage on schema ai to core_api;

-- Existing students have not opted into use of subscription history.
alter table core.users add column personalisation_enabled boolean not null default false;

create table ai.recommendations (
    student_id uuid not null references core.users on delete cascade,
    event_id uuid not null references core.events on delete cascade,
    reason text not null check (btrim(reason) <> ''),
    fallback boolean not null,
    created_at timestamptz not null default now(),
    primary key (student_id, event_id)
);
grant select, insert, update, delete on ai.recommendations to surprise_me;
grant select on ai.recommendations to core_api;

create view core.v_student_profile as
select u.id as student_id, u.departure_date, u.personalisation_enabled,
    array(select i.category_id from core.student_interests i where i.user_id = u.id order by i.category_id) as interests,
    array(select h.event_id from core.hidden_events h where h.user_id = u.id order by h.event_id) as hidden_event_ids,
    case when u.personalisation_enabled then coalesce((
        select jsonb_object_agg(history.category_id, history.times_subscribed)
        from (
            select e.category_id, count(*) as times_subscribed
            from core.subscriptions s join core.events e on e.id = s.event_id
            where s.user_id = u.id group by e.category_id
        ) history
    ), '{}'::jsonb) else '{}'::jsonb end as subscribed_category_counts
from core.users u
where u.status = 'ACTIVE' and u.role in ('STUDENT', 'ORGANISER') and u.departure_date is not null;

-- #47 adds the open-report exclusion here when event reports become persistent.
create view core.v_active_events as
select id, title, description, category_id, starts_at, ends_at, place_name, price
from core.events where status = 'PUBLISHED' and ends_at > now();

grant select on core.v_student_profile, core.v_active_events to surprise_me;
grant select on core.v_active_events to core_api;
