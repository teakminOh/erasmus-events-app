alter table core.verification_requests
    add column upload_until timestamptz not null default now(),
    add column cleanup_pending boolean not null default false;

-- Signed upload tokens issued by Storage outlive the app's five-minute window.
-- Serialize final object writes with moderator decisions, including token replay.
create function core.check_id_card_upload() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    perform 1 from core.verification_requests
    where id = new.name::uuid and status = 'PENDING' and reviewer_id is null
        and upload_until > clock_timestamp()
    for share;
    if not found then
        raise insufficient_privilege using message = 'ID-card upload window closed';
    end if;
    return new;
end
$$;
revoke all on function core.check_id_card_upload() from public;

do $$
begin
    if to_regnamespace('storage') is not null then
        update storage.buckets set allowed_mime_types = array['image/jpeg','image/png'],
            file_size_limit = 5242880 where id = 'id-cards';
        create trigger check_id_card_upload before insert or update on storage.objects
            for each row when (new.bucket_id = 'id-cards') execute function core.check_id_card_upload();
    end if;
end
$$;
