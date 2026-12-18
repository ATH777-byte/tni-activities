-- Allow the recruitment Edge Function (service_role) to read openings,
-- insert applications, and persist the created Discord ticket channel ID.
grant select, insert, update on table public.recruitment_openings to service_role;
grant select, insert, update on table public.recruitment_applications to service_role;
