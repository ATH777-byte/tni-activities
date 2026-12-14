-- Jalankan di Supabase SQL Editor (hanya membaca). Hasil yang BAIK: semua daftar kosong
-- kecuali yang memang sengaja publik (mis. personnel_field_options, recruitment_openings).
select schemaname, tablename from pg_tables where schemaname='public' and not rowsecurity;            -- tabel tanpa RLS
select table_name, privilege_type from information_schema.role_table_grants
  where table_schema='public' and grantee='anon' order by 1,2;                                          -- hak tabel untuk anon
select tablename, policyname, roles, cmd from pg_policies where schemaname='public' order by 1;        -- ringkasan policy
select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');       -- RPC security-definer yang bisa dipanggil anon
