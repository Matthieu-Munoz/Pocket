-- Run as migration owner. Pass role through psql -v role=... (never an end user).
GRANT USAGE ON SCHEMA admin TO :"role";
GRANT SELECT ON admin.people,admin.devices,admin.connections,admin.storage,admin.summary,admin.purges,admin.daily,admin.counters,admin.jobs,admin.job_history,admin.policy TO :"role";
GRANT SELECT,INSERT,DELETE ON admin.approvals TO :"role";
GRANT UPDATE(mode,capacity,revision) ON admin.policy TO :"role";
GRANT SELECT,INSERT ON admin.audit TO :"role";
GRANT SELECT,INSERT,UPDATE,DELETE ON admin.credentials,admin.sessions,admin.challenges TO :"role";
GRANT SELECT,DELETE ON admin.enrollment TO :"role";
GRANT EXECUTE ON FUNCTION admin.account_command(uuid,text,uuid) TO :"role";
