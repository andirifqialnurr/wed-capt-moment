DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wcm_backend') THEN
    CREATE ROLE wcm_backend NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  ELSIF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'wcm_backend'
      AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'Existing wcm_backend role has unexpected privileges';
  END IF;
END $$;
--> statement-breakpoint
REVOKE ALL ON SCHEMA wcm FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA wcm FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA wcm TO wcm_backend;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA wcm TO wcm_backend;
--> statement-breakpoint
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname = 'wcm' LOOP
    EXECUTE format('ALTER TABLE wcm.%I ENABLE ROW LEVEL SECURITY', item.tablename);
    EXECUTE format('ALTER TABLE wcm.%I FORCE ROW LEVEL SECURITY', item.tablename);
    EXECUTE format('CREATE POLICY wcm_backend_access ON wcm.%I FOR ALL TO wcm_backend USING (true) WITH CHECK (true)', item.tablename);
  END LOOP;
END $$;
