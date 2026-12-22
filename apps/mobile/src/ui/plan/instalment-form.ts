// _Paiement en plusieurs fois_ (plan.md § Instalment purchase): the form's
// state, its checks and its request, pure. _Nombre de mois_ splits the total
// (the last payment takes the remainder: the preview says so); _Chaque
// paiement_ lists one amount per month and the total follows them. _Groupe_
// starts unset, so an invalid save lands on it (Phase 4 plan, Task PF3).
import {
  type Cents,
  type Id,
  type InstalmentRequest,
  instalmentPreview,
  instalmentSchedule,
  type MonthKey,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { CHOOSE_GROUP } from "./copy";

export type InstalmentMode = "count" | "payments";

export type InstalmentForm = {
  name: string;
  /** Typed in _Nombre de mois_ mode; the payments' sum in _Chaque paiement_. */
  total: Cents | null;
  totalError: string | null;
  mode: InstalmentMode;
  /** _Nombre de mois_, as typed. */
  count: string;
  /** _Chaque paiement_: one per month, from `firstMonth`. */
  payments: (Cents | null)[];
  firstMonth: MonthKey;
  /** _Prélevé le_, as typed. */
  dueDay: string;
  groupId: Id | null;
  accountId: Id | null;
};

export type InstalmentField =
  | "name"
  | "total"
  | "count"
  | "payments"
  | "firstMonth"
  | "dueDay"
  | "groupId";

export const INSTALMENT_FIELDS: readonly InstalmentField[] = [
  "name",
  "total",
  "count",
  "payments",
  "firstMonth",
  "dueDay",
  "groupId",
];

export type InstalmentErrors = Partial<Record<InstalmentField, string>> & {
  /** _Chaque paiement_: the payment fields left empty, by index. */
  paymentAt?: Record<number, string>;
};

export function emptyInstalmentForm({
  current,
  defaultAccountId,
}: {
  current: MonthKey;
  defaultAccountId: Id | null;
}): InstalmentForm {
  return {
    name: "",
    total: null,
    totalError: null,
    mode: "count",
    count: "",
    payments: [],
    firstMonth: current,
    dueDay: "",
    groupId: null,
    accountId: defaultAccountId,
  };
}

/** A whole number typed in a field, null when empty, NaN when not a number. */
export function readWhole(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** The most payment fields _Chaque paiement_ shows (the API's bound). */
export const MAX_PAYMENTS = 10 * 12;

function paymentCount(text: string) {
  const count = readWhole(text);
  return count !== null &&
    Number.isInteger(count) &&
    count >= 2 &&
    count <= MAX_PAYMENTS
    ? count
    : null;
}

/**
 * Switches mode. Into _Chaque paiement_: one field per month of the count,
 * prefilled with the split when the total divides. Back to _Nombre de
 * mois_: the count is the number of payments, the total their sum.
 */
export function setMode(
  form: InstalmentForm,
  mode: InstalmentMode,
): InstalmentForm {
  if (mode === form.mode) return form;
  if (mode === "payments") {
    const count = readWhole(form.count);
    const n =
      count !== null && Number.isInteger(count) && count >= 1
        ? Math.min(count, MAX_PAYMENTS)
        : 2;
    let payments: (Cents | null)[] = Array.from({ length: n }, () => null);
    if (form.total !== null) {
      try {
        payments = instalmentSchedule(form.total, n);
      } catch {
        // A total too small to split: the fields start empty.
      }
    }
    return {
      ...form,
      mode,
      count: String(n),
      payments,
      total: sumOf(payments),
    };
  }
  return { ...form, mode, count: String(form.payments.length) };
}

/** _Nombre de mois_ in _Chaque paiement_ mode: fields added (empty) or dropped at the end. */
export function setCount(form: InstalmentForm, text: string): InstalmentForm {
  if (form.mode === "count") return { ...form, count: text };
  const size = paymentCount(text);
  // Keep the draft amounts during a partial edit (e.g. typing 12). They
  // cannot be previewed or submitted until the count agrees again.
  if (size === null) return { ...form, count: text };
  const payments = Array.from(
    { length: size },
    (_, i) => form.payments[i] ?? null,
  );
  return { ...form, count: text, payments, total: sumOf(payments) };
}

/** One payment typed; the total follows. */
export function setPayment(
  form: InstalmentForm,
  index: number,
  cents: Cents | null,
): InstalmentForm {
  const payments = form.payments.map((p, i) => (i === index ? cents : p));
  return { ...form, payments, total: sumOf(payments) };
}

function sumOf(payments: readonly (Cents | null)[]): Cents | null {
  if (payments.length === 0 || payments.some((p) => p === null)) return null;
  return payments.reduce<number>((s, p) => s + (p ?? 0), 0) as Cents;
}

/** The preview under the fields (pencil), or null while it can't be saved as typed. */
export function instalmentFormPreview(
  form: InstalmentForm,
  months?: readonly MonthKey[],
): string | null {
  const count = paymentCount(form.count);
  if (form.total === null || count === null) return null;
  if (form.mode === "payments") {
    if (count !== form.payments.length || form.payments.some((p) => p === null))
      return null;
    return instalmentPreview(
      {
        total: form.total,
        payments: form.payments as Cents[],
        firstMonth: form.firstMonth,
      },
      months,
    );
  }
  return instalmentPreview(
    {
      total: form.total,
      count,
      firstMonth: form.firstMonth,
    },
    months,
  );
}

export type InstalmentValidation =
  | { ok: true; body: Omit<InstalmentRequest, "id"> }
  | { ok: false; errors: InstalmentErrors; fields: InstalmentField[] };

/** Every field checked at once (on submit), first message per field. */
export function validateInstalment(form: InstalmentForm): InstalmentValidation {
  const errors: InstalmentErrors = {};
  const name = form.name.trim();
  if (name === "") errors.name = SCHEMA_MESSAGES.lineName;

  const count = readWhole(form.count);
  if (form.mode === "count") {
    if (form.total === null) {
      errors.total =
        form.totalError ??
        (count !== null
          ? SCHEMA_MESSAGES.instalmentHalf
          : SCHEMA_MESSAGES.amountMissing);
    }
    if (count === null) {
      errors.count =
        form.total !== null
          ? SCHEMA_MESSAGES.instalmentHalf
          : SCHEMA_MESSAGES.instalmentNeither;
    } else if (!Number.isInteger(count) || count < 1) {
      errors.count = SCHEMA_MESSAGES.instalmentCountMin;
    } else if (count < 2 || count > MAX_PAYMENTS) {
      errors.count = SCHEMA_MESSAGES.invalidRequest;
    } else if (form.total !== null) {
      try {
        instalmentSchedule(form.total, count);
      } catch {
        errors.total = SCHEMA_MESSAGES.invalidRequest;
      }
    }
  } else {
    const empty: Record<number, string> = {};
    form.payments.forEach((p, i) => {
      if (p === null) empty[i] = SCHEMA_MESSAGES.amountMissing;
    });
    if (Object.keys(empty).length > 0) {
      errors.paymentAt = empty;
      errors.payments = SCHEMA_MESSAGES.amountMissing;
    }
    if (paymentCount(form.count) !== form.payments.length) {
      errors.count = "Indique entre 2 et 120 mois";
    }
  }

  const day = readWhole(form.dueDay);
  if (day === null || !Number.isInteger(day) || day < 1 || day > 31) {
    errors.dueDay = SCHEMA_MESSAGES.dayOutOfRange;
  }
  if (form.groupId === null) errors.groupId = CHOOSE_GROUP;

  const fields = INSTALMENT_FIELDS.filter((f) => errors[f] !== undefined);
  if (fields.length > 0 || form.groupId === null || form.total === null) {
    return { ok: false, errors, fields };
  }
  const split =
    form.mode === "count"
      ? { count: count as number }
      : { payments: form.payments as Cents[] };
  return {
    ok: true,
    body: {
      name,
      groupId: form.groupId,
      total: form.total,
      ...split,
      firstMonth: form.firstMonth,
      dueDay: day as number,
      accountId: form.accountId,
    },
  };
}

/** Whether anything was typed or picked (patterns § Leaving unsaved changes). */
export function instalmentChanged(
  start: InstalmentForm,
  now: InstalmentForm,
): boolean {
  return JSON.stringify(start) !== JSON.stringify(now);
}
