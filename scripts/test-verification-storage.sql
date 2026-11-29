-- Run against the empty disposable PostgreSQL service. Model the Storage tables
-- and browser roles used by the migration. Roll back before normal CI migrations.
begin;
create role anon;
create role authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean not null);
create table storage.objects (bucket_id text not null, name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert on storage.objects to anon, authenticated;
create policy example_broad_policy on storage.objects for all using (true) with check (true);
insert into storage.buckets values ('id-cards', 'id-cards', true);
insert into storage.objects values ('id-cards', 'sample'), ('event-images', 'sample');

\ir ../supabase/migrations/20261128000100_core.sql
\ir ../supabase/migrations/20261128000600_organiser_verification.sql

do $$
begin
    if (select public from storage.buckets where id = 'id-cards') is distinct from false then
        raise exception 'Expected a private id-cards bucket';
    end if;
end
$$;

set local role core_api;
do $$
declare
    student uuid := gen_random_uuid();
    moderator uuid := gen_random_uuid();
    request_id uuid := gen_random_uuid();
begin
    insert into core.users (id, name, school_email, password_hash, role, status)
    values (student, 'Student', 'student@example.invalid', 'unused', 'STUDENT', 'ACTIVE'),
           (moderator, 'Moderator', 'moderator@example.invalid', 'unused', 'MODERATOR', 'ACTIVE');
    insert into core.verification_requests (id, user_id) values (request_id, student);
    begin
        insert into core.verification_requests (id, user_id) values (gen_random_uuid(), student);
        raise exception 'Duplicate pending request accepted';
    exception when unique_violation then null;
    end;
    update core.verification_requests set reviewer_id = moderator where id = request_id;
    begin
        update core.verification_requests set status = 'REJECTED', decided_at = now() where id = request_id;
        raise exception 'Rejection accepted without a reason';
    exception when check_violation then null;
    end;
    update core.verification_requests set status = 'REJECTED', rejection_reason = 'Unreadable',
        decided_at = now() where id = request_id;
    insert into core.verification_requests (id, user_id) values (gen_random_uuid(), student);
end
$$;

set local role anon;
do $$
begin
    if exists (select from storage.objects where bucket_id = 'id-cards')
        or not exists (select from storage.objects where bucket_id = 'event-images') then
        raise exception 'Anonymous reads must respect bucket isolation';
    end if;
end
$$;
set local role authenticated;
do $$
begin
    if exists (select from storage.objects where bucket_id = 'id-cards') then
        raise exception 'Authenticated user can read a private ID card';
    end if;
    begin
        insert into storage.objects values ('id-cards', 'unsigned-upload');
        raise exception 'Authenticated user can upload without a signed URL';
    exception when insufficient_privilege then null;
    end;
end
$$;
rollback;
