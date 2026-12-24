-- Run by activate.sh --recover, in one transaction. The passkeys go before the
-- sessions: a sign-in in progress holds its passkey's row, so this waits for it
-- to end and the session it opened goes too.
begin;
select pg_advisory_xact_lock(hashtextextended('pocket/admin-keys', 0));
delete from admin.challenges;
delete from admin.credentials;
delete from admin.sessions;
insert into admin.audit(actor, action) values ('operator', 'recovery');
commit;
