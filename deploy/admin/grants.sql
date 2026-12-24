-- Run as migration owner, in one transaction. Pass role through psql -v role=... (never an end user).
-- Its own grants on the admin and public schemas become exactly those below. A
-- role that would hold more another way stops the script, and nothing changes.
SET LOCAL pocket.role TO :"role";
DO $$
DECLARE role oid := (SELECT oid FROM pg_catalog.pg_roles WHERE rolname=current_setting('pocket.role'));
 parents text := (SELECT string_agg(roleid::regrole::text,', ') FROM pg_catalog.pg_auth_members WHERE member=role);
BEGIN
 IF role IS NULL THEN RAISE EXCEPTION 'No role %', current_setting('pocket.role'); END IF;
 IF parents IS NOT NULL THEN
   RAISE EXCEPTION '% is a member of %: revoke that membership first', role::regrole, parents;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_default_acl, aclexplode(defaclacl) a WHERE a.grantee=role) THEN
   RAISE EXCEPTION 'Default privileges grant % rights on new objects: revoke them first (\ddp lists them)', role::regrole;
 END IF;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA admin,public FROM :"role";
REVOKE ALL ON ALL SEQUENCES IN SCHEMA admin,public FROM :"role";
REVOKE ALL ON ALL ROUTINES IN SCHEMA admin,public FROM :"role";
REVOKE ALL ON SCHEMA admin,public FROM :"role";
GRANT USAGE ON SCHEMA admin TO :"role";
GRANT SELECT ON admin.people,admin.devices,admin.connections,admin.storage,admin.summary,admin.purges,admin.daily,admin.counters,admin.jobs,admin.job_history,admin.policy TO :"role";
GRANT SELECT,INSERT,DELETE ON admin.approvals TO :"role";
GRANT UPDATE(mode,capacity,revision) ON admin.policy TO :"role";
-- Its rows' id and time come from the server.
GRANT SELECT,INSERT(actor,action,target,reason,outcome) ON admin.audit TO :"role";
GRANT SELECT,INSERT,UPDATE,DELETE ON admin.credentials,admin.sessions,admin.challenges TO :"role";
GRANT SELECT,DELETE ON admin.enrollment TO :"role";
GRANT EXECUTE ON FUNCTION admin.account_command(uuid,text,uuid,text,text) TO :"role";
