import {
  ledgerWithWrites,
  transactionCommands,
} from "../commands/transactions";
import type { CommandContext } from "../commands/types";
import type { Id, IsoDate } from "../domain/primitives";
import {
  type TransactionUpsert,
  transactionUpsertSchema,
} from "../domain/transactions";
import {
  savingsGroups,
  warningProjection,
  warningSources,
} from "../engine/comptes-warning";
import { potAvailable } from "../engine/pots";
import { formatMoney, NBSP } from "../format/money";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { COMPTES_COPY } from "../ui/comptes/copy";
import { dayWords } from "../ui/home";
import { accountsBundle } from "./accounts";
import { comptesPaths } from "./comptes-paths";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";

export type TransferDraft = Pick<
  TransactionUpsert,
  "accountId" | "potId" | "toAccountId" | "toPotId" | "amount"
> & { origin: "ordinary" | "warning" };

/** Use a fresh transaction id per form. No write, even on a valid preview.
 * Call again at submit with the latest local state before issuing the command. */
export function transferRead(
  state: LocalState,
  ctx: CommandContext,
  id: Id,
  draft: TransferDraft,
) {
  const { accountId, potId, toAccountId, toPotId, amount } = draft;
  const invalid = (message: string) => ({ ok: false as const, message });
  if (state.record("transaction", id))
    return { ok: false as const, alreadySubmitted: true, message: null };
  if (accountId === toAccountId && potId === toPotId)
    return invalid(COMPTES_COPY.samePlace);
  const active = (id: Id | null) => {
    const a = id && state.get("account", id);
    return a && !a.archivedAt && a.kind !== "loan" && a.kind !== "mealVoucher";
  };
  if (!toAccountId || !active(accountId) || !active(toAccountId))
    return invalid(COMPTES_COPY.goneAccount);
  const b = accountsBundle(state, { today: ctx.today });
  const source = b.accounts.find((a) => a.id === accountId);
  if (!source) return invalid(COMPTES_COPY.goneAccount);
  const from = b.pots.find(
    (p) => p.id === potId && p.accountId === accountId && !p.archivedAt,
  );
  if (
    (potId && !from) ||
    (toPotId &&
      !b.pots.some(
        (p) => p.id === toPotId && p.accountId === toAccountId && !p.archivedAt,
      ))
  )
    return invalid(COMPTES_COPY.gonePot);
  const savings = savingsGroups(b).find((g) => g.account.id === accountId);
  let available = Math.max(
    0,
    from
      ? Math.min(savings?.bankRoom ?? source.balance, potAvailable(from))
      : (savings?.loose ?? source.balance),
  );
  if (draft.origin === "warning") {
    const paths =
      source.kind === "current"
        ? comptesPaths(
            monthInputWithRules(state, b.rules, b.current),
            b,
            source.id,
          )
        : new Map();
    const selected = warningSources(b, paths).find(
      (s) => s.accountId === accountId && s.potId === potId,
    );
    available = selected?.available ?? 0;
  }
  const sorting = accountId === toAccountId && !potId && toPotId;
  if (amount > available)
    return invalid(
      `Il n’y a que ${formatMoney(available)}${sorting ? " à ranger" : ""}`,
    );
  const parsed = transactionUpsertSchema.safeParse({
    type: "transfer",
    date: ctx.today,
    accountId,
    toAccountId,
    potId,
    toPotId,
    amount,
  });
  if (!parsed.success)
    return invalid(parsed.error.issues[0]?.message ?? COMPTES_COPY.samePlace);
  const command = {
    type: "transaction.upsert" as const,
    id,
    body: parsed.data,
  };
  const outcome = transactionCommands["transaction.upsert"](
    state,
    command,
    ctx,
  );
  if ("error" in outcome) return invalid(outcome.message);
  const after = ledgerWithWrites(state, outcome.writes, ctx);
  return inReadScope(after, () => {
    const bundle = accountsBundle(after, { today: ctx.today });
    const destination = bundle.accounts.find((a) => a.id === toAccountId);
    if (!destination) return invalid(COMPTES_COPY.goneAccount);
    const input = monthInputWithRules(after, bundle.rules, bundle.current);
    const projected = comptesPaths(input, bundle, destination.id).get(
      destination.id,
    );
    if (!projected) return invalid(COMPTES_COPY.goneAccount);
    const last = projected.points.at(-1);
    if (!last) throw new RangeError("Empty account forecast");
    const { end, missing } = warningProjection(projected);
    const target =
      bundle.pots.find((p) => p.id === toPotId)?.name ?? destination.name;
    return {
      ok: true as const,
      command,
      saved: `${formatMoney(amount)} vers ${target}`,
      undo: { type: "transaction.delete" as const, id },
      bankReminder:
        draft.origin === "warning" ? COMPTES_COPY.bankReminder : null,
      balance: destination.balance,
      end,
      missing,
      endText: `${destination.name} au ${dayWords(last.day)}${NBSP}: ${formatMoney(end)}`,
      shortage:
        missing > 0 ? `Il manquera encore ${formatMoney(missing)}` : null,
    };
  });
}

/** The transient ledger has its own clock and ids, never the device’s.
 * Only the command leaves this read. The store supplies the real context. */
export function transferPreview(
  state: LocalState,
  today: IsoDate,
  id: Id,
  draft: TransferDraft,
) {
  let index = 0;
  return transferRead(
    state,
    {
      today,
      now: `${today}T12:00:00.000Z`,
      deviceId: id,
      newId: () => idFor("transaction", ["preview", id, String(index++)]),
    },
    id,
    draft,
  );
}
