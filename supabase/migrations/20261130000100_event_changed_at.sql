-- When an event's time or place last changed (#45), so the event page can say so. Null if it never changed.
-- Additive and nullable, so the running API version keeps working while this is deployed (ADR-014).
alter table core.events add column changed_at timestamptz;
