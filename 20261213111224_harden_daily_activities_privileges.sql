-- Restrict public and authenticated table privileges to the operations used by the app.
REVOKE ALL PRIVILEGES ON TABLE public.daily_activities FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.staff_accounts FROM anon, authenticated;

-- Public visitors may submit report fields only. Status and timestamps use database defaults.
GRANT INSERT (discord_name, roblox_name, rank, position, branch, activity_date, category, description)
ON TABLE public.daily_activities TO anon;

-- Staff can read reports and update only their review status.
-- The RLS policies continue to decide which authenticated roles may perform each action.
GRANT SELECT, DELETE ON TABLE public.daily_activities TO authenticated;
GRANT UPDATE (status) ON TABLE public.daily_activities TO authenticated;

-- Staff-account administration remains restricted by the existing admin-only RLS policies.
GRANT SELECT, INSERT, DELETE ON TABLE public.staff_accounts TO authenticated;

-- Cache JWT-derived role checks once per statement for better RLS performance.
ALTER POLICY "Admin can delete activities"
ON public.daily_activities
USING (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

ALTER POLICY "Staff can update activities"
ON public.daily_activities
USING (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = ANY (ARRAY['admin','staff']))
WITH CHECK (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = ANY (ARRAY['admin','staff']));

ALTER POLICY "Staff can view activities"
ON public.daily_activities
USING (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = ANY (ARRAY['admin','staff']));

ALTER POLICY "Admin can add staff accounts"
ON public.staff_accounts
WITH CHECK (role = 'staff' AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

ALTER POLICY "Admin can delete staff accounts"
ON public.staff_accounts
USING (role = 'staff' AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

ALTER POLICY "Admin can view staff accounts"
ON public.staff_accounts
USING (((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
