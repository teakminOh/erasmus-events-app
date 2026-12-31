-- "For you" looks up what a student joined, and the key starts with the event. Without this, the page reads every
-- subscription: 770 ms instead of 70 ms with 3,000 students and 16,000 subscriptions (NFR1).
create index subscriptions_user on core.subscriptions (user_id);
