-- "Surprise me" (#52) explains each pick by its category, e.g. "You haven't been to a Sports event yet".
-- The worker can't read core.categories, so the candidate view carries the category name. Columns are only
-- appended, which keeps existing readers (the Core API's /me/surprise-me) working (ADR-014).
create or replace view core.v_active_events as
select e.id, e.title, e.description, e.category_id, e.starts_at, e.ends_at, e.place_name, e.price,
    c.name as category_name
from core.events e join core.categories c on c.id = e.category_id
where e.status = 'PUBLISHED' and e.ends_at > now();
