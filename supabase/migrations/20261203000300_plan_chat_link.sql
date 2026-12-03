-- Participants and group chat (F22). The creator can share a WhatsApp or Telegram invite link. The Core API checks
-- the link and shows it, with the list of who is going, only to the creator and to students who are going.
alter table core.events add column chat_link text check (chat_link like 'https://%');
