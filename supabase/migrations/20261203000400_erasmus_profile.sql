-- Erasmus profile (F23): where a student comes from and which languages they speak, shown to the people going to
-- the same plan. Optional, so existing accounts are unaffected. Not part of the anonymised AI views.
create table core.student_profiles (
    user_id uuid primary key references core.users,
    home_country char(2) check (home_country ~ '^[A-Z]{2}$'),
    languages text[] not null default '{}' check (cardinality(languages) <= 6)
);
grant select, insert, update on core.student_profiles to core_api;
