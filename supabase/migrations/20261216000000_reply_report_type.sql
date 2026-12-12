-- Replies to answers can be reported (its own migration: a new enum value can't be used in the transaction
-- that adds it; 20261216000001_replies.sql uses it).
alter type report_target add value if not exists 'reply';
