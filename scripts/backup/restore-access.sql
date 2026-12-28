-- Only on a dedicated recovery cluster. Recreate the application grants omitted by pg_dump.
BEGIN;
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relnamespace = 'public'::regnamespace AND p.polname = 'tenant_scope'
        AND c.relrowsecurity AND c.relforcerowsecurity) < 32 THEN
    RAISE EXCEPTION 'Missing forced tenant policies';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    CREATE ROLE mds_tenant NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'mds_tenant' AND
    (rolcanlogin OR rolsuper OR rolbypassrls OR rolinherit OR rolcreatedb OR rolcreaterole OR rolreplication))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member = 'mds_tenant'::regrole) THEN
    RAISE EXCEPTION 'Unsafe tenant role';
  END IF;
  IF NOT pg_has_role(current_user, 'mds_tenant', 'MEMBER') THEN
    EXECUTE format('GRANT mds_tenant TO %I', current_user);
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO mds_tenant;
SELECT format('GRANT %s ON %s public.%I TO mds_tenant',
  CASE WHEN relkind = 'S' THEN 'USAGE, SELECT' ELSE 'SELECT, INSERT, UPDATE, DELETE' END,
  CASE WHEN relkind = 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, relname)
FROM pg_class c WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','S')
AND NOT EXISTS (SELECT FROM pg_depend WHERE classid = 'pg_class'::regclass AND objid = c.oid AND deptype = 'e')
\gexec
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mds_tenant;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO mds_tenant;
SET LOCAL ROLE mds_tenant;
SET LOCAL app.temple_id = '00000000-0000-0000-0000-000000000000';
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.temple_gates WHERE temple_id <> current_setting('app.temple_id')::uuid) THEN
    RAISE EXCEPTION 'Temple isolation failed';
  END IF;
END $$;
COMMIT;
