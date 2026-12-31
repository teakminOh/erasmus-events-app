-- Friends (F8, #60, rule 7), event invites, and the contact links friends see (F27).
-- One row per pair of students, whoever asked. A declined request stays, so it can't be sent again. REMOVED means
-- the addressee ended the friendship: the requester can't ask again, the addressee can.
create table core.friendships (
    requester_id uuid not null references core.users,
    addressee_id uuid not null references core.users,
    status text not null default 'PENDING' check (status in ('PENDING','ACCEPTED','DECLINED','REMOVED')),
    message text check (char_length(message) between 1 and 300),
    created_at timestamptz not null default now(),
    primary key (requester_id, addressee_id),
    check (requester_id <> addressee_id)
);
create unique index friendships_one_per_pair
    on core.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee on core.friendships (addressee_id);

create table core.event_invites (
    from_id uuid not null references core.users,
    to_id uuid not null references core.users,
    event_id uuid not null references core.events,
    dismissed boolean not null default false,
    created_at timestamptz not null default now(),
    primary key (to_id, event_id, from_id),
    check (from_id <> to_id)
);
create index event_invites_from on core.event_invites (from_id);

grant select, insert, update, delete on core.friendships, core.event_invites to core_api;

-- Optional. Returned only to the student and to accepted friends.
alter table core.student_profiles
    add column instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
    add column whatsapp text check (whatsapp ~ '^\+[1-9][0-9]{6,14}$');
