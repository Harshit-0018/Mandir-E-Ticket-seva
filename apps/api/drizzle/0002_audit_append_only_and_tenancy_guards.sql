-- M1: database-enforced invariants (hand-written, reviewed).

-- 1. Audit log is append-only (SECURITY_DESIGN §7). Blocks UPDATE, DELETE and TRUNCATE for every role.
CREATE OR REPLACE FUNCTION audit_log_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only (% is not allowed)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_reject_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_reject_mutation();
--> statement-breakpoint

-- 2. A temple that has had an admin must always keep at least one ACTIVE temple_admin,
--    so a temple can never lock itself out by demoting or suspending its last admin.
CREATE OR REPLACE FUNCTION memberships_keep_one_admin() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.role = 'temple_admin' AND OLD.status = 'ACTIVE'
     AND (TG_OP = 'DELETE' OR NEW.role <> 'temple_admin' OR NEW.status <> 'ACTIVE') THEN
    IF NOT EXISTS (
      SELECT 1 FROM memberships m
       WHERE m.temple_id = OLD.temple_id
         AND m.id <> OLD.id
         AND m.role = 'temple_admin'
         AND m.status = 'ACTIVE'
    ) AND EXISTS (SELECT 1 FROM temples t WHERE t.id = OLD.temple_id) THEN
      RAISE EXCEPTION 'temple % must keep at least one active temple_admin', OLD.temple_id
        USING ERRCODE = 'check_violation', CONSTRAINT = 'memberships_last_admin';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER memberships_keep_one_admin
  BEFORE UPDATE OR DELETE ON memberships
  FOR EACH ROW EXECUTE FUNCTION memberships_keep_one_admin();
