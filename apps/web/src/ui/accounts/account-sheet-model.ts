import {
  ApiError,
  accountsBundle,
  accountUndoCheck,
  allocationSheet,
  comptesPage,
  COMPTES_COPY as copy,
  correctionSaved,
  correctionSheet,
  type Id,
  type IsoDate,
  inReadScope,
  type LocalState,
  MINUS,
  monthlySheet,
  type PendingShown,
  pendingGuard,
  pendingReview,
  SCHEMA_MESSAGES,
  settlementId,
  type TransferDraft,
  transferPlaces,
  transferPreview,
} from "@pocket/shared";
import type { Run } from "@/ui/plan/local-data";
import {
  formatMoneyInput,
  readMoneyInput,
} from "@/ui/system/money-field-logic";
import { saveTrial } from "./save-trial";

export type AccountSheetRequest =
  | { kind: "correct"; id: Id }
  | { kind: "allocate"; id: Id }
  | { kind: "pending"; id: Id }
  /** A pot's monthly amount, typed: from the one being tried, if any. */
  | { kind: "monthly"; id: Id; amount?: number }
  | { kind: "transfer"; draft: TransferDraft };

export type SheetWriter = {
  corrected?: (id: Id, balance: number) => void;
  today: IsoDate;
  latest: () => LocalState;
  run: Run;
  ignore: (command: { type: "transfer.delete"; id: Id }) => Promise<void>;
  show: (message: string, undo?: () => Promise<void>) => void;
};
export type PendingAction = "done" | "ignore";
/** What a sheet did before it closed, for who opened it. */
export type SheetEnd = PendingAction | "kept";
export type SheetAction = "submit" | Id | PendingAction;

export function amountKey(raw: string, key: string, fresh: boolean) {
  if (key === "clear") return "";
  if (key === "sign") return /^[−-]/.test(raw) ? raw.slice(1) : MINUS + raw;
  const text = fresh ? "" : raw;
  if (key === "back") return text.slice(0, -1);
  if (key === ",") {
    if (/[.,]/.test(text)) return text;
    return /\d/.test(text) ? `${text},` : `${text}0,`;
  }
  if (/[.,]\d{2}$/.test(text)) return text;
  return text.replace(/^([−-]?)0$/, "$1") + key;
}

const gone = (message: string) => ({ kind: "gone" as const, message });
const conflict = (message: string) => new ApiError(409, "conflict", message);

/** Keep the exact typed string, including a trailing comma. An untouched
 * amount follows the live balance until the first edit. */
export function readSheet(
  state: LocalState,
  today: IsoDate,
  tx: Id,
  sheet: AccountSheetRequest,
  text?: string,
) {
  return inReadScope(state, () => {
    if (sheet.kind === "monthly") {
      const parsed = text === undefined ? null : readMoneyInput(text);
      const typed =
        parsed === null
          ? sheet.amount
          : "cents" in parsed
            ? parsed.cents
            : null;
      const { input } = comptesPage(state, today);
      const form = monthlySheet(input, today, sheet.id, typed);
      if (!form) return gone(copy.goneLine);
      return {
        ...form,
        kind: sheet.kind,
        raw: text ?? formatMoneyInput(form.amount),
        error: text && parsed && "error" in parsed ? parsed.error : null,
      };
    }
    const b = accountsBundle(state, { today });
    if (sheet.kind === "pending") {
      const review = pendingReview(b, sheet.id, tx);
      return review
        ? { kind: "pending" as const, ...review }
        : gone(copy.goneTransfer);
    }
    const signed = sheet.kind === "correct";
    const parsed =
      text === undefined
        ? undefined
        : readMoneyInput(text, { allowZero: signed, allowNegative: signed });
    const cents = parsed && ("cents" in parsed ? parsed.cents : null);
    const partial = !text || (signed && (text === MINUS || text === "-"));
    const error = parsed && "error" in parsed && !partial ? parsed.error : null;
    if (sheet.kind === "correct") {
      const form = correctionSheet(b, sheet.id, cents);
      if (!form) return gone(copy.goneAccount);
      return {
        ...form,
        kind: sheet.kind,
        raw: text ?? formatMoneyInput(form.amount),
        error:
          form.amount !== null && !form.command
            ? SCHEMA_MESSAGES.amountTooLarge
            : error,
      };
    }
    // If the previous leader disappeared mid-save, the write can arrive
    // with the next snapshot. Never let a retry edit that transaction.
    if (state.record("transaction", tx)) return gone(copy.goneTransfer);
    if (sheet.kind === "allocate") {
      const form = allocationSheet(b, sheet.id, tx, cents);
      if (!form)
        return gone(
          b.accounts.some((a) => a.id === sheet.id && !a.archivedAt)
            ? copy.gonePot
            : copy.goneAccount,
        );
      return {
        ...form,
        kind: sheet.kind,
        raw: text ?? formatMoneyInput(form.amount),
        error,
      };
    }
    const { draft } = sheet;
    const { accountId, potId, toAccountId, toPotId } = draft;
    // _De_ holds back an account with nothing to send; _Vers_ has them all.
    const sources = transferPlaces(b, "from");
    const places = transferPlaces(b, "to");
    for (const [account, pot, offered] of [
      [accountId, potId, sources],
      [toAccountId, toPotId, places],
    ] as const) {
      const current = b.accounts.find((a) => a.id === account && !a.archivedAt);
      if (!current) return gone(copy.goneAccount);
      if (offered.some((p) => p.accountId === account && p.potId === pot))
        continue;
      if (pot) return gone(copy.gonePot);
      // A turned transfer keeps its account in sight, though it has nothing
      // to send: the sentence under it says how much is missing.
      const place = places.find((p) => p.accountId === account && !p.potId);
      if (!place) return gone(copy.goneAccount);
      offered.push(place);
    }
    const amount = cents === undefined ? draft.amount : cents;
    const preview = amount
      ? transferPreview(state, today, tx, { ...draft, amount })
      : null;
    const same = accountId === toAccountId && potId === toPotId;
    return {
      kind: sheet.kind,
      title: copy.transfer,
      raw: text ?? (amount ? formatMoneyInput(amount) : ""),
      sources,
      places,
      draft,
      preview,
      error:
        error ??
        (same
          ? copy.samePlace
          : preview && !preview.ok
            ? preview.message
            : null),
      hint: preview?.ok
        ? [preview.endText, preview.shortage].filter(Boolean).join(" · ")
        : null,
      reminder: draft.origin === "warning" ? copy.bankReminder : null,
    };
  });
}
export type SheetView = ReturnType<typeof readSheet>;

/** One lifetime per open form, or one per pending id for the slip and
 * its detail. The second activation waits for the original outcome. */
export function saveOnce() {
  const pending = new Map<string, Promise<void>>();
  return (key: string, save: () => Promise<void>) => {
    const busy = pending.get(key);
    if (busy) return busy;
    const job = save().finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  };
}

type Undo = { type: "transaction.delete" | "transfer.restore"; id: Id };
function saved(
  writer: SheetWriter,
  message: string,
  undo: Undo | null,
  confirmedId?: Id,
) {
  const check = undo && accountUndoCheck(writer.latest(), undo, confirmedId);
  writer.show(
    message,
    undo && check
      ? async () => {
          const problem = check(writer.latest());
          if (problem) throw conflict(problem);
          await writer.run({ ...undo, ...check.guard });
        }
      : undefined,
  );
}

/** Reread the exact account and pot pair and the funds still available
 * immediately before dispatching. Only the result can authorize an undo. */
export async function saveSheet(
  writer: SheetWriter,
  tx: Id,
  sheet: AccountSheetRequest,
  text: string,
  action: SheetAction,
) {
  const state = writer.latest();
  const view = readSheet(state, writer.today, tx, sheet, text);
  if (view.kind === "gone") throw conflict(view.message);
  if (view.kind === "pending") throw conflict(copy.goneTransfer);
  if (view.error) throw conflict(view.error);
  if (view.kind === "monthly") {
    if (sheet.kind !== "monthly" || !view.valid || view.amount === null)
      throw conflict(view.hint ?? SCHEMA_MESSAGES.amountMissing);
    const kept = await saveTrial(
      writer.latest,
      writer.today,
      sheet.id,
      view.lineId,
      view.amount,
      writer.run,
    );
    return writer.show(kept.message, async () => {
      await kept.undo();
    });
  }
  if (view.kind === "correct") {
    if (!view.command) throw conflict(SCHEMA_MESSAGES.amountMissing);
    const result = correctionSaved(
      await writer.run<"account.correct">(view.command),
    );
    if (result.undo)
      writer.corrected?.(view.command.id, view.command.body.balance);
    return saved(writer, result.message, result.undo);
  }
  if (view.kind === "allocate") {
    const pot = view.pots.find((p) => p.id === action);
    if (!pot) throw conflict(copy.gonePot);
    if (!pot.command || !pot.saved) throw conflict(view.hint);
    await writer.run(pot.command);
    return saved(writer, pot.saved, pot.undo);
  }
  const { preview } = view;
  if (!preview?.ok) throw conflict(SCHEMA_MESSAGES.amountMissing);
  await writer.run(preview.command);
  saved(writer, preview.saved, preview.undo);
}

export async function savePending(
  writer: SheetWriter,
  id: Id,
  action: PendingAction,
  shown?: PendingShown,
) {
  const state = writer.latest();
  const tx = settlementId(
    id,
    state.get("pendingTransfer", id)?.transferTransactionId,
  );
  const review = pendingReview(
    accountsBundle(state, { today: writer.today }),
    id,
    tx,
    shown,
  );
  if (!review) throw conflict(copy.goneTransfer);
  const guard = pendingGuard(state, id);
  if (action === "done") {
    const done = await writer.run<"transfer.done">({
      ...review.done.command,
      ...guard,
    });
    // transfer.done also answers a confirmation made on another device.
    if (done.transaction.id !== tx) throw conflict(copy.goneTransfer);
  } else {
    await writer.ignore({ ...review.ignore.command, ...guard });
  }
  saved(
    writer,
    review[action].saved,
    review[action].undo,
    action === "done" ? id : undefined,
  );
}
