-- Registrasi Pejabat: data masuk lewat Edge Function `register-official` (service role), bukan langsung dari browser.
create table if not exists public.official_registrations (
  id uuid primary key default gen_random_uuid(),
  roblox_username text not null check (roblox_username ~ '^[A-Za-z0-9_]{3,20}$'),
  roblox_rank text not null check (char_length(roblox_rank) between 1 and 80),
  roblox_profile_url text not null check (roblox_profile_url ~ '^https://(www\.)?roblox\.com/users/[0-9]{1,15}/profile/?$'),
  position text not null check (char_length(position) between 1 and 120),
  discord_username text check (discord_username is null or char_length(discord_username) between 2 and 32),
  status text not null default 'pending' check (status in ('pending','ticket_opened','ticket_failed','done','rejected')),
  discord_channel_id text,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists official_registrations_created_idx on public.official_registrations (created_at desc);
create index if not exists official_registrations_ip_idx on public.official_registrations (ip_hash, created_at desc);
alter table public.official_registrations enable row level security;
revoke all on public.official_registrations from anon, authenticated;
