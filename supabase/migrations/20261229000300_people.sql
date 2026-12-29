-- People who arrived around the same time (F26). Opt-in: nobody is listed, or sees the list, until they turn it on.
-- The photo is a small JPEG that the website crops and re-encodes, kept in the row so that deleting the account
-- (rule 18) deletes it in the same transaction. Neither column is part of the anonymised AI views.
alter table core.student_profiles
    add column discoverable boolean not null default false,
    add column photo bytea check (octet_length(photo) between 1 and 102400);
