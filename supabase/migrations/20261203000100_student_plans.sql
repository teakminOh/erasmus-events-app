-- Student plans (F20): any active student can post a plan such as a weekend trip or a hike that others join.
-- Verified organisers keep publishing official events. The kind is fixed when the event is created.
alter table core.events add column kind text not null default 'OFFICIAL' check (kind in ('OFFICIAL','PLAN'));

-- Categories for what Erasmus students do together. Fixed ids, so every environment has the same ones.
insert into core.categories (id, name, approved) values
    ('6a0c1f2e-0001-4c5e-9b1a-000000000001', 'Weekend trip', true),
    ('6a0c1f2e-0001-4c5e-9b1a-000000000002', 'Hike & nature', true),
    ('6a0c1f2e-0001-4c5e-9b1a-000000000003', 'Language exchange', true),
    ('6a0c1f2e-0001-4c5e-9b1a-000000000004', 'Food & drinks', true),
    ('6a0c1f2e-0001-4c5e-9b1a-000000000005', 'Study group', true)
on conflict do nothing;
