-- admin.account_command runs as the migrator (SECURITY DEFINER). With pg_temp
-- left out of its search path, Postgres searches the caller's temporary schema
-- first for types, so the restricted admin role could swap timestamptz for a
-- domain of its own and run code as the owner. Searched last, pg_temp can't.
ALTER FUNCTION admin.account_command(uuid,text,uuid) SET search_path = pg_catalog, pg_temp;
