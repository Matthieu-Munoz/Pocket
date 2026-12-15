-- Private schema owned by the migrator. Runtime grants are provisioned separately.
CREATE SCHEMA admin;
REVOKE ALL ON SCHEMA admin FROM PUBLIC;
CREATE TABLE admin.policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 mode text NOT NULL CHECK (mode IN ('closed','invite','open')),
 capacity integer NOT NULL CHECK (capacity BETWEEN 0 AND 10000000),
 public_enabled boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1
);
CREATE TABLE admin.approvals(email text PRIMARY KEY CHECK (email = lower(trim(email))), added_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE admin.suspensions(user_id uuid PRIMARY KEY REFERENCES public.users ON DELETE CASCADE, since timestamptz NOT NULL DEFAULT now());
CREATE TABLE admin.credentials(id text PRIMARY KEY, key_bytes bytea NOT NULL, counter bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE admin.sessions(digest text PRIMARY KEY, subject text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), seen_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE admin.enrollment(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), digest text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE admin.challenges(id uuid PRIMARY KEY DEFAULT uuidv7(), challenge text NOT NULL, binding text NOT NULL, purpose text NOT NULL, expires_at timestamptz NOT NULL DEFAULT now()+ interval '3 minutes');
CREATE TABLE admin.audit(id uuid PRIMARY KEY DEFAULT uuidv7(), at timestamptz NOT NULL DEFAULT now(), actor text NOT NULL, action text NOT NULL, target uuid REFERENCES public.users ON DELETE SET NULL, reason text, outcome text NOT NULL DEFAULT 'ok');
CREATE INDEX audit_at ON admin.audit(at DESC);
CREATE TABLE admin.daily(day date PRIMARY KEY, accounts integer NOT NULL, active7 integer NOT NULL, active30 integer NOT NULL, devices integer NOT NULL, cloud integer NOT NULL, bytes bigint NOT NULL, sampled_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE admin.counters(day date NOT NULL, kind text NOT NULL, attempts bigint NOT NULL DEFAULT 0, failures bigint NOT NULL DEFAULT 0, duration_ms bigint NOT NULL DEFAULT 0, PRIMARY KEY(day,kind));
CREATE TABLE admin.jobs(name text PRIMARY KEY, completed_at timestamptz NOT NULL, ok boolean NOT NULL, value bigint);
-- Preserve a bounded run history. The jobs table is the latest state of each check.
CREATE TABLE admin.job_history(
 id uuid PRIMARY KEY DEFAULT uuidv7(), name text NOT NULL, completed_at timestamptz NOT NULL,
 ok boolean NOT NULL, value bigint
);
CREATE FUNCTION admin.record_job() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD IS DISTINCT FROM NEW THEN
   INSERT INTO admin.job_history(name,completed_at,ok,value) VALUES(NEW.name,NEW.completed_at,NEW.ok,NEW.value);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER record_job AFTER INSERT OR UPDATE ON admin.jobs FOR EACH ROW EXECUTE FUNCTION admin.record_job();
CREATE INDEX audit_target ON admin.audit(target,id DESC) WHERE target IS NOT NULL;
CREATE VIEW admin.people AS
 SELECT u.id,u.name,u.email,u.created_at,u.last_sign_in_at,u.deletion_requested_at,s.since AS suspended_at,
 (SELECT max(last_seen_at) FROM public.devices d WHERE d.user_id=u.id AND revoked_at IS NULL) AS seen_at
 FROM public.users u LEFT JOIN admin.suspensions s ON s.user_id=u.id;
CREATE VIEW admin.devices AS
 SELECT d.id,d.user_id,d.platform,d.app_version,d.created_at,d.last_seen_at,d.revoked_at,d.stopped_at,
 CASE WHEN p.sync_mode='cloud' THEN d.pulled_seq >= coalesce((SELECT max(seq) FROM public.sync_records r WHERE r.pocket_id=d.pocket_id),0) END AS caught_up
 FROM public.devices d JOIN public.pockets p ON p.id=d.pocket_id;
CREATE VIEW admin.connections AS SELECT id,user_id,device_id,client,created_at,last_seen_at,expires_at FROM public.sessions WHERE expires_at>now();
CREATE VIEW admin.storage AS
 SELECT m.user_id,p.id,p.sync_mode,coalesce((SELECT sum(size) FROM public.sync_records r WHERE r.pocket_id=p.id),0) AS bytes
 FROM public.pockets p JOIN public.pocket_members m ON m.pocket_id=p.id;
CREATE VIEW admin.purges AS SELECT (purged_at AT TIME ZONE 'Europe/Paris')::date AS day,count(*)::int AS total FROM public.deletion_journal GROUP BY 1;
CREATE VIEW admin.summary AS SELECT
 (SELECT count(*)::int FROM public.users) AS accounts,
 (SELECT count(DISTINCT user_id)::int FROM public.devices WHERE revoked_at IS NULL AND last_seen_at >= now()-interval '168 hours') AS active7,
 (SELECT count(DISTINCT user_id)::int FROM public.devices WHERE revoked_at IS NULL AND last_seen_at >= now()-interval '720 hours') AS active30,
 (SELECT count(*)::int FROM public.devices WHERE revoked_at IS NULL) AS devices,
 (SELECT count(*)::int FROM public.pockets WHERE sync_mode='cloud') AS cloud,
 (SELECT count(*)::int FROM public.pockets) AS pockets,
 (SELECT coalesce(sum(size),0) FROM public.sync_records) AS bytes,
 (SELECT count(*)::int FROM public.users WHERE deletion_requested_at IS NOT NULL) AS pending,
 (SELECT count(*)::int FROM public.users WHERE deletion_requested_at < now()-interval '31 days') AS overdue;
-- Count creations, including accounts later purged, without retaining any identifiers.
CREATE FUNCTION admin.count_registration() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO admin.counters(day,kind,attempts) VALUES ((NEW.created_at AT TIME ZONE 'Europe/Paris')::date,'signup',1)
 ON CONFLICT(day,kind) DO UPDATE SET attempts=admin.counters.attempts+1;
 RETURN NEW;
END $$;
CREATE TRIGGER count_registration AFTER INSERT ON public.users FOR EACH ROW EXECUTE FUNCTION admin.count_registration();
INSERT INTO admin.counters(day,kind,attempts) SELECT (created_at AT TIME ZONE 'Europe/Paris')::date,'signup',count(*) FROM public.users GROUP BY 1;
CREATE FUNCTION admin.account_command(uid uuid, op text, sid uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE pending timestamptz;
BEGIN
 SELECT deletion_requested_at INTO STRICT pending FROM public.users WHERE id=uid FOR UPDATE;
 CASE op
 WHEN 'suspend' THEN INSERT INTO admin.suspensions(user_id) VALUES(uid);
 WHEN 'restore' THEN DELETE FROM admin.suspensions WHERE user_id=uid;
 WHEN 'request_delete' THEN
   IF pending IS NOT NULL THEN RAISE EXCEPTION 'already pending'; END IF;
   UPDATE public.users SET deletion_requested_at=now(),updated_at=now() WHERE id=uid;
 WHEN 'cancel_delete' THEN
   IF pending IS NULL OR pending < now()-interval '720 hours' THEN RAISE EXCEPTION 'not pending'; END IF;
   UPDATE public.users SET deletion_requested_at=NULL,updated_at=now() WHERE id=uid;
 WHEN 'end_session' THEN
   DELETE FROM public.sessions WHERE user_id=uid AND id=sid;
   IF NOT FOUND THEN RAISE EXCEPTION 'session missing'; END IF;
 WHEN 'end_all' THEN NULL;
 ELSE RAISE EXCEPTION 'unknown command';
 END CASE;
 IF op IN ('suspend','request_delete','end_all') THEN DELETE FROM public.sessions WHERE user_id=uid; END IF;
END $$;
REVOKE ALL ON FUNCTION admin.account_command(uuid,text,uuid) FROM PUBLIC;
CREATE FUNCTION admin.snapshot() RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO admin.daily(day,accounts,active7,active30,devices,cloud,bytes)
 SELECT (now() AT TIME ZONE 'Europe/Paris')::date,accounts,active7,active30,devices,cloud,bytes FROM admin.summary
 ON CONFLICT(day) DO UPDATE SET accounts=excluded.accounts,active7=excluded.active7,active30=excluded.active30,
 devices=excluded.devices,cloud=excluded.cloud,bytes=excluded.bytes,sampled_at=now();
 DELETE FROM admin.job_history WHERE completed_at<now()-interval '90 days';
 DELETE FROM admin.enrollment WHERE expires_at<now();
 DELETE FROM admin.challenges WHERE expires_at<now();
 DELETE FROM admin.sessions WHERE seen_at<now()-interval '30 minutes' OR created_at<now()-interval '8 hours';
 DELETE FROM admin.audit WHERE at<now()-interval '6 months';
 INSERT INTO admin.jobs(name,completed_at,ok) VALUES('snapshot',now(),true)
 ON CONFLICT(name) DO UPDATE SET completed_at=now(),ok=true;
END $$;
SELECT admin.snapshot();
