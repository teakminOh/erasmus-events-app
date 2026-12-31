-- Deleting an account and clearing history (#16, business rules 17 and 18). The Core API anonymises the user row
-- and deletes the personal data it holds; these are the deletes it could not do before.
grant delete on core.student_profiles to core_api;
-- Only a PENDING request is deleted, with its ID card image. Decided requests keep the decision (rule 3).
grant delete on core.verification_requests to core_api;
-- "Surprise me" picks are personal history too.
grant delete on ai.recommendations to core_api;
