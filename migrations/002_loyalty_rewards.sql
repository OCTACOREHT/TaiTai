BEGIN;
ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS rewards jsonb;
ALTER TABLE loyalty_clients ADD COLUMN IF NOT EXISTS reward_overrides jsonb NOT NULL DEFAULT '[]';
UPDATE loyalty_settings SET rewards = (
  SELECT COALESCE(jsonb_agg(jsonb_build_object('stamp', n, 'text', 'Récompense surprise') ORDER BY n), '[]')
  FROM (SELECT DISTINCT unnest(ARRAY[4,8,stamps_required]) AS n) tiers WHERE n <= stamps_required
) WHERE rewards IS NULL;
ALTER TABLE loyalty_settings ALTER COLUMN rewards SET NOT NULL,
  ALTER COLUMN rewards SET DEFAULT '[{"stamp":4,"text":"Récompense surprise"},{"stamp":8,"text":"Récompense surprise"},{"stamp":10,"text":"Récompense surprise"}]';
COMMIT;
