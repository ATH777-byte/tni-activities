-- Mabes TNI recruitment and promotion application workflow.
create table if not exists public.recruitment_openings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  opening_type text not null check (opening_type in ('recruitment','promotion')),
  unit_name text not null default 'Mabes TNI',
  target_rank text,
  description text not null default '',
  requirements text not null default '',
  is_open boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.recruitment_applications (
  id uuid primary key default gen_random_uuid(),
  opening_id uuid not null references public.recruitment_openings(id) on delete cascade,
  roblox_username text not null check (char_length(btrim(roblox_username)) between 3 and 32),
  discord_username text not null check (char_length(btrim(discord_username)) between 2 and 64),
  roblox_profile_url text not null check (char_length(roblox_profile_url) between 20 and 300),
  real_age smallint not null check (real_age between 1 and 99),
  current_stage text not null default 'administrasi' check (current_stage in ('administrasi','interview','akademik','kesamaptaan','pantukhir')),
  stage_scores jsonb not null default '{}'::jsonb,
  stage_notes jsonb not null default '{}'::jsonb,
  final_result text not null default 'pending' check (final_result in ('pending','passed','failed')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create unique index if not exists recruitment_applications_opening_roblox_uidx on public.recruitment_applications (opening_id, lower(roblox_username));
create index if not exists recruitment_applications_opening_submitted_idx on public.recruitment_applications (opening_id, submitted_at desc);
alter table public.recruitment_openings enable row level security;
alter table public.recruitment_applications enable row level security;
grant select on public.recruitment_openings to anon, authenticated;
grant insert, update, delete on public.recruitment_openings to authenticated;
grant select, update on public.recruitment_applications to authenticated;
drop policy if exists "Public can view open recruitment listings" on public.recruitment_openings;
create policy "Public can view open recruitment listings" on public.recruitment_openings for select to anon, authenticated
using (is_open = true or (select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'));
drop policy if exists "Operators manage recruitment openings" on public.recruitment_openings;
create policy "Operators manage recruitment openings" on public.recruitment_openings for all to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'))
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'));
drop policy if exists "Operators view recruitment applications" on public.recruitment_applications;
create policy "Operators view recruitment applications" on public.recruitment_applications for select to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'));
drop policy if exists "Operators update recruitment applications" on public.recruitment_applications;
create policy "Operators update recruitment applications" on public.recruitment_applications for update to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'))
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','operator'));
create or replace function public.submit_recruitment_application(p_opening_id uuid,p_roblox_username text,p_discord_username text,p_roblox_profile_url text,p_real_age integer)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_application_id uuid;
begin
  if p_opening_id is null or p_roblox_username is null or char_length(btrim(p_roblox_username)) not between 3 and 32
    or p_discord_username is null or char_length(btrim(p_discord_username)) not between 2 and 64
    or p_roblox_profile_url is null or p_roblox_profile_url !~* '^https?://(www\\.)?roblox\\.com/users/[0-9]+/profile/?$'
    or p_real_age is null or p_real_age not between 1 and 99 then
    return jsonb_build_object('code','INVALID_INPUT');
  end if;
  if not exists (select 1 from public.recruitment_openings where id=p_opening_id and is_open=true) then
    return jsonb_build_object('code','OPENING_CLOSED');
  end if;
  insert into public.recruitment_applications(opening_id,roblox_username,discord_username,roblox_profile_url,real_age)
  values(p_opening_id,btrim(p_roblox_username),btrim(p_discord_username),btrim(p_roblox_profile_url),p_real_age)
  on conflict (opening_id, (lower(roblox_username))) do nothing returning id into v_application_id;
  if v_application_id is null then return jsonb_build_object('code','ALREADY_APPLIED'); end if;
  return jsonb_build_object('code','OK','application_id',v_application_id);
end;
$function$;
revoke all on function public.submit_recruitment_application(uuid,text,text,text,integer) from public;
grant execute on function public.submit_recruitment_application(uuid,text,text,text,integer) to anon,authenticated;
create or replace function public.review_recruitment_application(p_application_id uuid,p_stage text,p_score numeric,p_note text default null,p_result text default null)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_role text := auth.jwt() -> 'app_metadata' ->> 'role';
begin
  if auth.uid() is null or v_role not in ('admin','operator') then return jsonb_build_object('code','FORBIDDEN'); end if;
  if p_application_id is null or p_stage not in ('administrasi','interview','akademik','kesamaptaan','pantukhir')
    or p_score is null or p_score < 0 or p_score > 100
    or (p_result is not null and p_result not in ('pending','passed','failed'))
    or char_length(coalesce(p_note,'')) > 1000 then return jsonb_build_object('code','INVALID_INPUT'); end if;
  update public.recruitment_applications
  set current_stage=p_stage,stage_scores=stage_scores || jsonb_build_object(p_stage,p_score),
      stage_notes=case when nullif(btrim(coalesce(p_note,'')),'') is null then stage_notes else stage_notes || jsonb_build_object(p_stage,btrim(p_note)) end,
      final_result=coalesce(p_result,final_result),reviewed_at=now(),reviewed_by=auth.uid()
  where id=p_application_id;
  if not found then return jsonb_build_object('code','NOT_FOUND'); end if;
  return jsonb_build_object('code','OK');
end;
$function$;
revoke all on function public.review_recruitment_application(uuid,text,numeric,text,text) from public;
grant execute on function public.review_recruitment_application(uuid,text,numeric,text,text) to authenticated;
insert into public.recruitment_openings(title,opening_type,unit_name,description,requirements,is_open)
select seed.title,seed.opening_type,seed.unit_name,seed.description,seed.requirements,false
from (values
('Rekrutmen Pusat Polisi Militer TNI','recruitment','Puspom TNI','Penerimaan personel untuk satuan Pusat Polisi Militer TNI dalam lingkungan roleplay.','Memiliki akun Roblox dan Discord aktif; bersedia mengikuti seluruh tahapan seleksi.'),
('Rekrutmen Pusat Penerangan TNI','recruitment','Puspen TNI','Penerimaan personel untuk satuan Pusat Penerangan TNI dalam lingkungan roleplay.','Memiliki akun Roblox dan Discord aktif; bersedia mengikuti seluruh tahapan seleksi.'),
('Rekrutmen Sekretariat Umum TNI','recruitment','Setum TNI','Penerimaan personel untuk satuan Sekretariat Umum TNI dalam lingkungan roleplay.','Memiliki akun Roblox dan Discord aktif; bersedia mengikuti seluruh tahapan seleksi.'),
('Pendaftaran Kenaikan Pangkat Pama','promotion','Mabes TNI','Pendaftaran usulan kenaikan pangkat Perwira Pertama (Pama).','Data personel harus sesuai ketentuan internal roleplay.'),
('Pendaftaran Kenaikan Pangkat Pamen','promotion','Mabes TNI','Pendaftaran usulan kenaikan pangkat Perwira Menengah (Pamen).','Data personel harus sesuai ketentuan internal roleplay.'),
('Pendaftaran Kenaikan Pangkat Pati','promotion','Mabes TNI','Pendaftaran usulan kenaikan pangkat Perwira Tinggi (Pati).','Data personel harus sesuai ketentuan internal roleplay.')
) as seed(title,opening_type,unit_name,description,requirements)
where not exists(select 1 from public.recruitment_openings existing where existing.title=seed.title and existing.opening_type=seed.opening_type);
