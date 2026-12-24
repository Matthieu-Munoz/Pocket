import type { Command } from "../commands";
import type { DB } from "./access";
import { actionOf } from "./commands";

/** Refusals kept in an hour before sign-in, and in all: the first leaves the second room. */
const REFUSALS = { signedOut: 20, all: 200 };

/**
 * Notes a refused request with what it asked. The account is kept only when
 * it exists. Past the hour's limit before sign-in, one row says so and
 * nothing more is added.
 */
export async function noteRefusal(
  db: DB,
  actor: string,
  signedIn: boolean,
  command?: Command,
) {
  const account = command?.type === "account" ? command : null;
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended('pocket/admin-refusals',0))`;
    const { count } =
      await tx`insert into admin.audit(actor,action,target,reason,outcome)
 select ${actor},${command ? actionOf(command) : "authentication"},(select id from admin.people where id=${account?.id ?? null}::uuid),${account?.reason ?? null},'refused'
 where (select count(*) from admin.audit where outcome='refused' and at>now()-interval '1 hour')<${signedIn ? REFUSALS.all : REFUSALS.signedOut}`;
    if (!count && !signedIn)
      await tx`insert into admin.audit(actor,action) select ${actor},'refusals_limit'
 where not exists(select 1 from admin.audit where action='refusals_limit' and at>now()-interval '1 hour')`;
  });
}

/**
 * Notes that people's names and addresses were listed, never the words
 * searched. One row a minute: a search asks again at every letter.
 */
export async function noteListing(
  db: DB,
  actor: string,
  action: "search" | "overview",
) {
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended('pocket/admin-listings',0))`;
    await tx`insert into admin.audit(actor,action) select ${actor},${action}
 where not exists(select 1 from admin.audit where actor=${actor} and action=${action} and at>now()-interval '1 minute')`;
  });
}
