import {
  accountsBundle,
  allocationSheet,
  type Cents,
  comptesPage,
  COMPTES_COPY as copy,
  correctionSheet,
  type Id,
  type IsoDate,
  type LocalState,
  MAX_CENTS,
  monthlySheet,
  parseMoney,
  pendingReview,
  slipChoices,
  type TransferDraft,
  transferAmountSheet,
  transferPlaces,
  transferPreview,
} from "@pocket/shared";
import type { Digit } from "../add/keypad-input";
import { amountInputText } from "../system/amount";

export type AccountSheetRequest =
  | { kind: "correct" | "allocate" | "pending"; id: Id }
  | { kind: "transfer"; draft: TransferDraft }
  /** A pot's _Chaque mois_, typed; `amount`: the one already being tried. */
  | { kind: "monthly"; id: Id; amount?: Cents | undefined };

export type SheetDraft = {
  request: AccountSheetRequest;
  /** Undefined follows the live prefill. Empty means the user cleared it. */
  text?: string;
  endpointEdited?: boolean;
  /** A refused paste, over the amount `text`: until it is edited or changes,
   * that amount stays on screen and is worth nothing (KD3). */
  refused?: { text: string; message: string };
};
export type SheetKey = Digit | "," | "back" | "clear" | "sign";

/** The first digit replaces the suggested figure. Unlike Quick Add a bank
 * balance can be zero, signed and larger than a single purchase. */
export function editAmount(
  input: string | undefined,
  shown: string,
  key: SheetKey,
) {
  const text = input ?? "";
  if (key === "sign")
    return shown.startsWith("-") ? shown.slice(1) : `-${shown}`;
  if (key === "clear") return "";
  if (key === "back") return text.slice(0, -1);
  if (key === ",") {
    if (text.includes(",")) return null;
    return `${!text || text === "-" ? `${text}0` : text},`;
  }
  const next = (text + key).replace(/^(-?)0(?=\d)/, "$1");
  const cents = parseMoney(next);
  return cents === null || Math.abs(cents) > MAX_CENTS ? null : next;
}

type Endpoints = Pick<TransferDraft, "accountId" | "potId">;
export function placeKey({ accountId, potId }: Endpoints) {
  return `${accountId}/${potId ?? ""}`;
}

export function sheetRead(
  state: LocalState,
  today: IsoDate,
  transactionId: Id,
  draft: SheetDraft,
) {
  const view = readTyped(state, today, transactionId, draft);
  if (!refusal(view, draft) || !view || view.kind === "pending") return view;
  const none = readTyped(state, today, transactionId, { ...draft, text: "" });
  return none && none.kind !== "pending" ? { ...none, text: view.text } : none;
}

/** Why the last paste over the amount shown can't be one, or null. */
export function refusal(
  view: { kind: string; text?: string } | null,
  { refused }: SheetDraft,
): string | null {
  return refused && view?.text === refused.text ? refused.message : null;
}

/** _Autre montant_ on a transfer to make, as Home's slip has it (AC-03). */
function otherAmount(state: LocalState, today: IsoDate, id: Id) {
  const start = state.get("pendingTransfer", id)?.amount;
  const slip = comptesPage(state, today).view.slips.all.find(
    (s) => s.key === "transfer" && s.action.id === id,
  );
  if (start === undefined || slip?.key !== "transfer") return null;
  const choice = slipChoices(slip).find((c) => c.kind === "amount");
  return choice
    ? { label: choice.label, start, sheet: transferAmountSheet(slip, start) }
    : null;
}

function readTyped(
  state: LocalState,
  today: IsoDate,
  transactionId: Id,
  { request, text }: SheetDraft,
) {
  const b = accountsBundle(state, { today });
  const amount = text === undefined ? undefined : parseMoney(text);
  switch (request.kind) {
    case "pending": {
      const { id } = request;
      const review = pendingReview(b, id, transactionId);
      if (!review) return null;
      return {
        kind: "pending" as const,
        ...review,
        id,
        other: otherAmount(state, today, id),
      };
    }
    case "correct": {
      const view = correctionSheet(b, request.id, amount);
      if (!view) return null;
      const signed =
        b.accounts.find((a) => a.id === request.id)?.kind !== "loan";
      return {
        kind: "correct" as const,
        ...view,
        text: text ?? amountInputText(view.amount),
        signed,
      };
    }
    case "monthly": {
      const { input } = comptesPage(state, today);
      const typed = amount === undefined ? request.amount : amount;
      const view = monthlySheet(input, today, request.id, typed);
      return view
        ? {
            kind: "monthly" as const,
            ...view,
            text: text ?? amountInputText(view.amount),
          }
        : null;
    }
    case "allocate": {
      const view = allocationSheet(b, request.id, transactionId, amount);
      return view
        ? {
            kind: "allocate" as const,
            ...view,
            text: text ?? amountInputText(view.amount),
          }
        : null;
    }
    case "transfer": {
      const draft = {
        ...request.draft,
        amount: amount === undefined ? request.draft.amount : (amount ?? 0),
      };
      const keyed = (side: "from" | "to") =>
        transferPlaces(b, side).map((p) => ({ ...p, value: placeKey(p) }));
      const from = placeKey(draft);
      const places = keyed("to");
      // Nothing to send from it: a turned transfer keeps it in sight, and the
      // sentence under it says how much is missing.
      const sources = keyed("from");
      const turned = places.find((p) => p.value === from);
      if (turned && !sources.some((p) => p.value === from))
        sources.push(turned);
      const to = draft.toAccountId
        ? placeKey({ accountId: draft.toAccountId, potId: draft.toPotId })
        : null;
      // Never silently substitute the first pot in the picker. A removed
      // endpoint can be replaced explicitly without losing the typed sum.
      const sourceMissing = !sources.some((p) => p.value === from);
      const destinationMissing = !places.some((p) => p.value === to);
      const preview =
        draft.amount > 0
          ? transferPreview(state, today, transactionId, draft)
          : null;
      const valid =
        preview?.ok && !sourceMissing && !destinationMissing ? preview : null;
      let hint: string | null = null;
      if (valid)
        hint = [valid.endText, valid.shortage].filter(Boolean).join("\n");
      else if (preview && !preview.ok) hint = preview.message;
      else if (from === to) hint = copy.samePlace;
      else if (sourceMissing || destinationMissing) {
        const pot = sourceMissing ? draft.potId : draft.toPotId;
        const id = sourceMissing ? draft.accountId : draft.toAccountId;
        if (pot) hint = copy.gonePot;
        else if (!b.accounts.some((a) => a.id === id && !a.archivedAt))
          hint = copy.goneAccount;
      }
      return {
        kind: "transfer" as const,
        title: copy.transfer,
        text: text ?? amountInputText(draft.amount || null),
        from,
        to,
        sources,
        places,
        warning: draft.origin === "warning",
        hint,
        valid,
      };
    }
  }
}

export type SheetView = NonNullable<ReturnType<typeof sheetRead>>;
