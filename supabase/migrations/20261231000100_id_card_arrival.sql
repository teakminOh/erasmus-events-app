-- When the photo of an ID card reached Storage. The API creates the request before the browser uploads the photo, so
-- without this a moderator can't tell a complete request from one whose upload failed.
alter table core.verification_requests add column photo_at timestamptz;

-- As before, and it now also records the arrival. The update takes the row lock that the "for share" took, so a photo
-- still can't slip in while a moderator opens or decides the request.
create or replace function core.check_id_card_upload() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    update core.verification_requests set photo_at = clock_timestamp()
    where id = new.name::uuid and status = 'PENDING' and reviewer_id is null
        and upload_until > clock_timestamp();
    if not found then
        raise insufficient_privilege using message = 'ID-card upload window closed';
    end if;
    return new;
end
$$;

do $$
begin
    if to_regnamespace('storage') is not null then
        update core.verification_requests r set photo_at = r.submitted_at
        where exists (select from storage.objects o where o.bucket_id = 'id-cards' and o.name = r.id::text);
    end if;
end
$$;
