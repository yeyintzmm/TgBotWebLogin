create table if not exists public.zernio_credentials (
  user_id text primary key,
  api_key_ciphertext text not null,
  account_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.zernio_credentials enable row level security;

-- Backend uses the Supabase service-role key; no public client policy is created.
