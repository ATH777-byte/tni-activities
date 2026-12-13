-- Add member division data and preserve it as a snapshot on each activity report.
alter table public.members add column if not exists division text;
alter table public.daily_activities add column if not exists division text;

create or replace function public.verify_daily_activity_member(p_discord_name text, p_roblox_name text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_member public.members%rowtype;
begin
  if p_discord_name is null
     or char_length(btrim(p_discord_name)) not between 1 and 64
     or p_roblox_name is null
     or char_length(btrim(p_roblox_name)) not between 1 and 32 then
    return jsonb_build_object('code', 'INVALID_INPUT');
  end if;

  select m.* into v_member
  from public.members as m
  where lower(btrim(m.discord_name)) = lower(btrim(p_discord_name))
    and lower(btrim(m.roblox_name)) = lower(btrim(p_roblox_name))
    and m.active = true
  order by m.created_at desc
  limit 1;

  if not found then
    return jsonb_build_object('code', 'MEMBER_NOT_REGISTERED');
  end if;

  return jsonb_build_object(
    'code', 'OK',
    'member', jsonb_build_object(
      'rank', v_member.rank,
      'position', v_member.position,
      'branch', v_member.branch,
      'division', v_member.division
    )
  );
end;
$function$;

create or replace function public.submit_daily_activity(
  p_discord_name text,
  p_roblox_name text,
  p_activity_date date,
  p_category text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_member public.members%rowtype;
  v_report_id uuid;
  v_now_wib timestamp without time zone;
  v_window_start_wib timestamp without time zone;
begin
  v_now_wib := now() at time zone 'Asia/Jakarta';
  v_window_start_wib := date_trunc('day', v_now_wib) + time '06:00';

  if v_now_wib < v_window_start_wib then
    v_window_start_wib := v_window_start_wib - interval '1 day';
  end if;

  if p_discord_name is null or char_length(btrim(p_discord_name)) not between 1 and 64
     or p_roblox_name is null or char_length(btrim(p_roblox_name)) not between 1 and 32
     or p_activity_date is null or p_activity_date > v_now_wib::date
     or p_category is null or p_category not in ('Latihan','Operasional','Administrasi','Apel / Upacara','Kegiatan Satuan','Lainnya')
     or p_description is null or char_length(btrim(p_description)) not between 1 and 2000 then
    return jsonb_build_object('code','INVALID_INPUT');
  end if;

  select * into v_member
  from public.members m
  where lower(btrim(m.discord_name)) = lower(btrim(p_discord_name))
    and lower(btrim(m.roblox_name)) = lower(btrim(p_roblox_name))
    and m.active = true
  limit 1;

  if not found then return jsonb_build_object('code','MEMBER_NOT_REGISTERED'); end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member.id::text, 0));

  if exists (
    select 1 from public.daily_activities da
    where da.member_id = v_member.id
      and da.created_at >= (v_window_start_wib at time zone 'Asia/Jakarta')
  ) then
    return jsonb_build_object('code','RATE_LIMITED');
  end if;

  insert into public.daily_activities (
    member_id, discord_name, roblox_name, rank, "position", branch, division,
    activity_date, category, description, status
  ) values (
    v_member.id, v_member.discord_name, v_member.roblox_name, v_member.rank, v_member.position, v_member.branch, v_member.division,
    p_activity_date, p_category, btrim(p_description), 'pending_division'
  ) returning id into v_report_id;

  return jsonb_build_object('code','OK','report_id',v_report_id);
end;
$function$;
