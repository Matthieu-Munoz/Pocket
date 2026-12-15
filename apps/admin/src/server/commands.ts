import type { Command } from "../commands";
import { Rejected, type Tx } from "./access";

export async function perform(tx: Tx, actor: string, c: Command) {
  let action: string = c.type;
  if (c.type === "account") {
    if (
      (c.op === "request_delete" || c.op === "cancel_delete") &&
      c.reason !== "verified_request"
    )
      throw new Rejected(400);
    if (c.op === "end_session" && !c.session) throw new Rejected(400);
    await tx`select admin.account_command(${c.id}::uuid,${c.op},${c.session ?? null}::uuid)`;
    action = c.op;
  } else if (c.type === "registration" || c.type === "approval") {
    await tx`select pg_advisory_xact_lock(hashtextextended('pocket/sign-up',0))`;
    if (c.type === "registration") {
      const rows =
        await tx`update admin.policy set mode=${c.mode}, capacity=${c.capacity},revision=revision+1 where singleton and revision=${c.revision} and (${c.mode}<>'open' or public_enabled) returning revision`;
      if (!rows.length) throw new Rejected(409);
      action = `registration.${c.mode}.${c.capacity}`;
    } else {
      if (c.allow)
        await tx`insert into admin.approvals(email) values(${c.email}) on conflict do nothing`;
      else await tx`delete from admin.approvals where email=${c.email}`;
      action = c.allow ? "approval.add" : "approval.remove";
    }
  } else if (c.type === "remove_key") {
    await tx`select pg_advisory_xact_lock(hashtextextended('pocket/admin-keys',0))`;
    const rows =
      await tx`delete from admin.credentials where id=${c.id} and (select count(*) from admin.credentials)>1 returning id`;
    if (!rows.length) throw new Rejected(409);
    await tx`delete from admin.sessions`;
    await tx`delete from admin.challenges`;
  }
  await tx`insert into admin.audit(actor,action,target,reason) values(${actor},${action},${c.type === "account" ? c.id : null},${c.type === "account" ? c.reason : null})`;
}
