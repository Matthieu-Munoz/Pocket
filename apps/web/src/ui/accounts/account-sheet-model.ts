import {
  accountsBundle,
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
  pendingReview,
  SCHEMA_MESSAGES,
  type TransferDraft,
  transferPlaces,
  transferPreview,
} from "@pocket/shared";
import {
  formatMoneyInput,
  isUnfinishedMoney,
  readMoneyInput,
} from "@/ui/system/money-field-logic";
import {
  conflict,
  type PendingAction,
  type SheetWriter,
  saved,
} from "./pending-write";
import { saveTrial } from "./save-trial";

export type AccountSheetRequest =
  | { kind: "correct"; id: Id }
  | { kind: "allocate"; id: Id }
  | { kind: "pending"; id: Id }
  /** A pot's monthly amount, typed: from the one being tried, if any. */
  | { kind: "monthly"; id: Id; amount?: number }
  | { kind: "transfer"; draft: TransferDraft };

/** What a sheet did before it closed, for who opened it. */
export type SheetEnd = PendingAction | "kept";
export type SheetAction = "submit" | Id | PendingAction;

export function amountKey(raw: string, key: string, fresh: boolean) {
  if (key === "clear") return "";
  if (key === "sign") return /^[−-]/.test(raw) ? raw.slice(1) : MINUS + raw;
  const all = fresh ? "" : raw;
  if (key === "back") return all.slice(0, -1);
  // In a sum, the key goes on with its last term.
  const at = all.lastIndexOf("+") + 1;
  return all.slice(0, at) + termKey(all.slice(at), key);
}

function termKey(text: string, key: string) {
  if (key === ",") {
    if (/[.,]/.test(text)) return text;
    return /\d/.test(text) ? `${text},` : `${text}0,`;
  }
  if (/[.,]\d{2}$/.test(text)) return text;
  return text.replace(/^([−-]?)0$/, "$1") + key;
}

const gone = (message: string) => ({ kind: "gone" as const, message });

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
    const partial =
      !text || (isUnfinishedMoney(text) && (signed || !/[−-]/.test(text)));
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
