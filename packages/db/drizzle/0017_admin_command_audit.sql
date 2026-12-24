-- An account command and its audit row are one statement: a command that ends
-- without its row does not exist. The console passes who asked and why.
--
-- Locks, in the order every writer takes them (registerDevice,
-- apps/web/src/server/devices/devices.ts): the user's row first, then their
-- sessions. The audit row's reference to the user is covered by the first.
CREATE FUNCTION admin.apply_account_command(uid uuid, op text, sid uuid) RETURNS void
 LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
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
--> statement-breakpoint
REVOKE ALL ON FUNCTION admin.apply_account_command(uuid,text,uuid) FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION admin.account_command(uid uuid, op text, sid uuid, actor text, reason text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
 IF actor IS NULL OR actor='' THEN RAISE EXCEPTION 'actor missing'; END IF;
 IF reason IS NULL OR reason NOT IN ('support','security','verified_request') THEN RAISE EXCEPTION 'unknown reason'; END IF;
 IF op IN ('request_delete','cancel_delete') AND reason<>'verified_request' THEN RAISE EXCEPTION 'verified request needed'; END IF;
 PERFORM admin.apply_account_command(uid,op,sid);
 INSERT INTO admin.audit(actor,action,target,reason) VALUES(actor,op,uid,reason);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION admin.account_command(uuid,text,uuid,text,text) FROM PUBLIC;
--> statement-breakpoint
-- Without an actor or a reason, for the operator's own session and for a
-- console of the release before this one: its row names the database login.
CREATE OR REPLACE FUNCTION admin.account_command(uid uuid, op text, sid uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
 PERFORM admin.apply_account_command(uid,op,sid);
 INSERT INTO admin.audit(actor,action,target) VALUES(session_user::text,op,uid);
END $$;
