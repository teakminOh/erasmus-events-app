-- Run on disposable PostgreSQL after applying all migrations. Keep the seed unchanged.
begin;
set local role core_api;

do $$
declare
    student uuid := gen_random_uuid();
    category uuid := gen_random_uuid();
    university uuid;
    digest_one bytea := decode(repeat('01', 32), 'hex');
    digest_two bytea := decode(repeat('02', 32), 'hex');
begin
    select id into strict university from core.universities where email_domain = lower('ISEP.IPP.PT');
    if has_table_privilege(current_user, 'core.universities', 'INSERT') then
        raise exception 'Runtime role can change the list of accepted universities';
    end if;
    insert into core.users (id, name, school_email, password_hash, role, status, university_id)
        values (student, 'Test', 'fixture@example.invalid', 'fixture', 'STUDENT', 'PENDING_EMAIL', university);
    insert into core.categories (id, name, approved) values (category, 'Registration fixture', true);
    insert into core.student_interests (user_id, category_id) values (student, category);
    begin
        insert into core.student_interests (user_id, category_id) values (student, category);
        raise exception 'Duplicate interest was accepted';
    exception when unique_violation then null;
    end;

    insert into core.email_verification_tokens (user_id, token_hash, expires_at)
        values (student, digest_one, now() - interval '1 minute');
    delete from core.email_verification_tokens where token_hash = digest_one and expires_at > now();
    if found then raise exception 'Expired token was consumed'; end if;

    insert into core.email_verification_tokens (user_id, token_hash, expires_at)
        values (student, digest_two, now() + interval '1 hour')
        on conflict (user_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
    if exists (select from core.email_verification_tokens where token_hash = digest_one) then
        raise exception 'Resend retained the old digest';
    end if;
    delete from core.email_verification_tokens where token_hash = digest_two and expires_at > now();
    if not found then raise exception 'Current token could not be consumed'; end if;
    delete from core.email_verification_tokens where token_hash = digest_two and expires_at > now();
    if found then raise exception 'Token was consumed twice'; end if;
end
$$;
rollback;
