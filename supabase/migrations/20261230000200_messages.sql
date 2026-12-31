-- Chat between friends (F28, ADR-021, rule 26). The website makes the id, so sending again after a lost connection
-- never saves a message twice. A message is a text, an event to go to together, or both.
create table core.messages (
    id uuid primary key,
    sender_id uuid not null references core.users,
    recipient_id uuid not null references core.users,
    body text check (char_length(body) between 1 and 1000),
    event_id uuid references core.events,
    -- Not now(): a transaction that waited for another message must get the later time.
    sent_at timestamptz not null default clock_timestamp(),
    read_at timestamptz,
    -- The one who ended the friendship no longer has the chat. The other can still read and report it.
    hidden_from uuid references core.users,
    check (sender_id <> recipient_id),
    check (body is not null or event_id is not null),
    check (hidden_from in (sender_id, recipient_id))
);
create index messages_chat on core.messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), sent_at, id);
create index messages_sender on core.messages (sender_id, sent_at);
create index messages_recipient on core.messages (recipient_id);

grant select, insert, update, delete on core.messages to core_api;

-- The hi of the friendships that exist already becomes the first message, and an open invite between friends a
-- message with the event. From now on an invite is only sent with a hi.
insert into core.messages (id, sender_id, recipient_id, body, sent_at, read_at)
select gen_random_uuid(), requester_id, addressee_id, message, created_at, now()
from core.friendships where status = 'ACCEPTED' and message is not null;

insert into core.messages (id, sender_id, recipient_id, event_id, sent_at)
select gen_random_uuid(), i.from_id, i.to_id, i.event_id, i.created_at
from core.event_invites i join core.friendships f on f.status = 'ACCEPTED'
    and ((f.requester_id = i.from_id and f.addressee_id = i.to_id) or (f.requester_id = i.to_id and f.addressee_id = i.from_id))
where not i.dismissed;

delete from core.event_invites i where not exists (select from core.friendships f
    where f.status = 'PENDING' and f.requester_id = i.from_id and f.addressee_id = i.to_id);
