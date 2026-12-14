-- Migration: Programme Carte Fidélité TaïTaï

CREATE TABLE IF NOT EXISTS loyalty_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  stamps_required INTEGER NOT NULL DEFAULT 10,
  birthday_message TEXT NOT NULL DEFAULT 'Joyeux anniversaire {prenom} ! 🎉 Toute l''équipe de TaïTaï vous souhaite une merveilleuse journée. Passez nous voir pour célébrer !',
  auto_approve BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO loyalty_settings (id, stamps_required, birthday_message, auto_approve)
VALUES (
  'default',
  10,
  'Joyeux anniversaire {prenom} ! 🎉 Toute l''équipe de TaïTaï vous souhaite une merveilleuse journée. Passez nous voir pour célébrer !',
  true
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS loyalty_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  phone TEXT,
  email TEXT,
  qr_token TEXT NOT NULL UNIQUE,
  stamps_count INTEGER NOT NULL DEFAULT 0,
  gifts_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending')),
  last_birthday_sent_year INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_clients_qr_token ON loyalty_clients(qr_token);
CREATE INDEX IF NOT EXISTS idx_loyalty_clients_status ON loyalty_clients(status);
CREATE INDEX IF NOT EXISTS idx_loyalty_clients_birth_date ON loyalty_clients(birth_date);

CREATE TABLE IF NOT EXISTS loyalty_stamps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES loyalty_clients(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'stamp' CHECK (type IN ('stamp', 'gift_redeemed')),
  added_by TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_stamps_client_id ON loyalty_stamps(client_id);
CREATE INDEX IF NOT EXISTS idx_loyalty_stamps_created_at ON loyalty_stamps(created_at DESC);

CREATE TABLE IF NOT EXISTS loyalty_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES loyalty_clients(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  keys_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
