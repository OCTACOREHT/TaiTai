BEGIN;
ALTER TABLE public.loyalty_clients
  ALTER COLUMN birth_date DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.clients(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_clients_account_id_key ON public.loyalty_clients(account_id);
COMMIT;
