-- Run as migration owner, in one transaction. Pass role through psql -v role=... (never an end user).
-- The role ends with exactly what is granted below, whatever it held before.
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
