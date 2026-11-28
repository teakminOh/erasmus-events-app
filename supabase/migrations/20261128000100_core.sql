-- A separate login for the Core API receives membership in this restricted role.
create role core_api nologin;
create schema core;
revoke all on schema core from public;
grant usage on schema core to core_api;

create table core.users (
    id uuid primary key,
    name text not null,
    school_email text not null,
    password_hash text not null,
    role text not null check (role in ('STUDENT','ORGANISER','MODERATOR')),
    organisation_name text,
    status text not null check (status in ('PENDING_EMAIL','ACTIVE','SUSPENDED','DELETED')),
    arrival_date date,
    departure_date date
);
create unique index users_email_unique on core.users (lower(school_email));

create table core.categories (
    id uuid primary key, name text not null, approved boolean not null
);
create unique index categories_name_unique on core.categories (lower(name));

create table core.events (
    id uuid primary key, organiser_id uuid not null references core.users,
    category_id uuid not null references core.categories,
    place_name text not null, place_address text, title text not null, description text,
    starts_at timestamptz not null, ends_at timestamptz not null,
    price numeric(8,2) not null check (price >= 0), ticket_link text,
    status text not null check (status in ('PUBLISHED','CANCELLED','REMOVED')),
    check (ends_at > starts_at)
);
create table core.subscriptions (
    event_id uuid not null references core.events,
    user_id uuid not null references core.users,
    primary key (event_id,user_id)
);
create table core.demo_seed (version integer primary key);

grant select, insert, update on core.users, core.categories, core.events to core_api;
grant select, insert, delete on core.subscriptions to core_api;
grant select, insert on core.demo_seed to core_api;
