
create table if not exists public.personnel_field_options (
  field_key text primary key check (field_key in ('branch','division','rank','position')),
  options text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.personnel_field_options enable row level security;
grant select on public.personnel_field_options to anon, authenticated;
grant insert, update, delete on public.personnel_field_options to authenticated;
create policy "Anyone can read personnel field options"
on public.personnel_field_options for select to anon, authenticated using (true);
create policy "Admins manage personnel field options"
on public.personnel_field_options for all to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
insert into public.personnel_field_options(field_key, options) values
('branch', array['TNI AD','TNI AL','TNI AU']),
('division', coalesce((select array_agg(distinct trim(division) order by trim(division)) from public.members where nullif(trim(division),'') is not null), '{}'::text[])),
('rank', coalesce((select array_agg(distinct trim(rank) order by trim(rank)) from public.members where nullif(trim(rank),'') is not null), '{}'::text[])),
('position', coalesce((select array_agg(distinct trim(position) order by trim(position)) from public.members where nullif(trim(position),'') is not null), '{}'::text[]))
on conflict (field_key) do nothing;
