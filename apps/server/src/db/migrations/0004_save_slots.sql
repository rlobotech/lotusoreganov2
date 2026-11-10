-- Two save slots per account (replacing "one active party"), and no hardcore mode. The game is
-- pre-release: parties saved so far are removed (their characters, replays and feed go with them,
-- through the foreign keys) and players start again in an empty slot.
DELETE FROM parties;
DROP INDEX parties_one_active_solo;
ALTER TABLE parties DROP COLUMN mode;
ALTER TABLE parties ADD COLUMN slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 2);
CREATE UNIQUE INDEX parties_owner_slot ON parties (owner_user_id, slot);
