-- Wisdom became Energy and every attribute now starts at 10 for every hero. Saved parties are one
-- JSON document each, so the old attribute name is renamed wherever it appears (spent points,
-- item bonuses and requirements). Attribute points are reset when a party is next loaded
-- (normalizeMember in packages/world), which gives every hero the points its level earns.
UPDATE parties
SET state = replace(state::text, '"wis"', '"energy"')::jsonb
WHERE state::text LIKE '%"wis"%';
