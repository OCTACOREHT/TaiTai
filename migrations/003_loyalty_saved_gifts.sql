ALTER TABLE loyalty_clients
  ADD COLUMN IF NOT EXISTS saved_gifts JSONB NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(saved_gifts) = 'array');
