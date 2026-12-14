-- Migration 005: Clés VAPID persistantes & table d'abonnements Web Push
ALTER TABLE public.loyalty_settings
  ADD COLUMN IF NOT EXISTS vapid_public_key TEXT,
  ADD COLUMN IF NOT EXISTS vapid_private_key TEXT;

CREATE TABLE IF NOT EXISTS public.loyalty_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.loyalty_clients(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  keys_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_push_subs_client_id
  ON public.loyalty_push_subscriptions(client_id);
