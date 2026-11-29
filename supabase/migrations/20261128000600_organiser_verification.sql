create table core.verification_requests (
    id uuid primary key,
    user_id uuid not null references core.users,
    organisation_name text,
    status text not null default 'PENDING',
    rejection_reason text,
    reviewer_id uuid references core.users,
    submitted_at timestamptz not null default now(),
    decided_at timestamptz,
    check (reviewer_id <> user_id),
    check (decided_at >= submitted_at),
    check (
        (status = 'PENDING' and decided_at is null and rejection_reason is null)
        or (status = 'APPROVED' and decided_at is not null and reviewer_id is not null and rejection_reason is null)
        or (status = 'REJECTED' and decided_at is not null and reviewer_id is not null
            and rejection_reason is not null and btrim(rejection_reason) <> '')
    )
);

create unique index verification_one_pending_per_user
    on core.verification_requests (user_id) where status = 'PENDING';

grant select, insert, update on core.verification_requests to core_api;

-- The request UUID is also the object key. No names or signed URLs are stored.
-- Plain PostgreSQL supports the Core API without the Supabase Storage extension.
do $$
begin
    if to_regnamespace('storage') is null and to_regrole('supabase_storage_admin') is null then
        return;
    end if;

    insert into storage.buckets (id, name, public)
    values ('id-cards', 'id-cards', false)
    on conflict (id) do update set public = false;

    -- Keep browser roles out even if another bucket later gains a permissive policy.
    create policy private_id_cards on storage.objects as restrictive
        for all to anon, authenticated
        using (bucket_id <> 'id-cards')
        with check (bucket_id <> 'id-cards');
end
$$;
