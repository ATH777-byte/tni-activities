create or replace function public.verify_daily_activity_member(
  p_discord_name text,
  p_roblox_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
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
      'branch', v_member.branch
    )
  );
end;
$function$;

revoke all on function public.verify_daily_activity_member(text, text) from public;
revoke all on function public.verify_daily_activity_member(text, text) from anon;
revoke all on function public.verify_daily_activity_member(text, text) from authenticated;
grant execute on function public.verify_daily_activity_member(text, text) to anon, authenticated;
