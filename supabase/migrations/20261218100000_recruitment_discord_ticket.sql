alter table public.recruitment_applications
  add column if not exists discord_channel_id text;
create index if not exists recruitment_applications_discord_channel_idx
  on public.recruitment_applications (discord_channel_id)
  where discord_channel_id is not null;
