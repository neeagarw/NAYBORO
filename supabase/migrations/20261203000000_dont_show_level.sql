-- "Show on my profile as" gets a fourth choice: Don't show. Its own migration because a new enum value can't be
-- used in the same transaction that adds it (the rules that use it are in 20261203010000_redesign_rules.sql).
alter type root_level add value if not exists 'hidden';
