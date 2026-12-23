// _Achat en plusieurs fois_ as pure data (plan.md § Instalment purchase):
// the dialog's state, its preview (pots-shared's `instalmentPreview`) and
// the `POST lines/instalment` body. Messages are the shared schemas'.
import {
  type Cents,
  type Group,
  type Id,
  type InstalmentRequest,
  instalmentPreview,
  instalmentRequestSchema,
  instalmentSchedule,
  type MonthKey,
  SCHEMA_MESSAGES,
} from "@pocket/shared";

export type InstalmentMode = "count" | "payments";

export type InstalmentForm = {
  name: string;
  /** _Montant total_; in _Chaque paiement_ the sum of the payments. */
  total: Cents | null;
  /** The total field's own message (unreadable text), if any. */
  totalError: string | null;
  mode: InstalmentMode;
  /** _Nombre de mois_ as typed. */
  count: string;
  /** _Chaque paiement_: one amount per month, in order. */
  payments: (Cents | null)[];
  /** _Premier paiement_. */
  firstMonth: MonthKey;
  /** _Prélevé le_ as typed. */
  dueDay: string;
  groupId: string;
  accountId: string | null;
};

export type InstalmentField =
  | "name"
  | "total"
  | "count"
  | "payments"
  | "dueDay"
  | "groupId";

export type InstalmentErrors = Partial<Record<InstalmentField, string>>;

/** The group plan.md files a purchase in: _Prêts_ when there is one. */
function loansGroup(groups: readonly Group[]): Group | undefined {
  const live = groups.filter((g) => g.archivedAt === null);
  const key = (name: string) =>
    name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase("fr-FR")
      .trim();
  return live.find((g) => key(g.name) === "prets") ?? live[0];
}

/** A purchase already tested: its price, how many payments, on which day. */
export type InstalmentPrefill = { total: Cents; count: number; dueDay: number };

export function emptyInstalmentForm({
  current,
  groups,
  defaultAccountId,
  prefill,
}: {
  current: MonthKey;
  groups: readonly Group[];
  defaultAccountId: string | null;
  prefill?: InstalmentPrefill;
}): InstalmentForm {
  return {
    name: "",
    total: prefill?.total ?? null,
    totalError: null,
    mode: "count",
    count: prefill ? String(prefill.count) : "",
    payments: [],
    firstMonth: current,
    dueDay: prefill ? String(prefill.dueDay) : "",
    groupId: loansGroup(groups)?.id ?? "",
    accountId: defaultAccountId,
  };
}

/** A whole number as typed (`4`); NaN for anything else, null when empty. */
function readInt(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  return /^\d+$/.test(t) ? Number(t) : Number.NaN;
}

/** The even split of a total in `count` payments, or null when it can't be made. */
function evenSplit(total: Cents | null, count: number | null): Cents[] | null {
  if (total === null || count === null || Number.isNaN(count) || count < 1) {
    return null;
  }
  try {
    return instalmentSchedule(total, count);
  } catch {
    return null;
  }
}

const sum = (payments: readonly (Cents | null)[]): Cents | null =>
  payments.every((p) => p !== null)
    ? (payments.reduce<number>((s, p) => s + (p ?? 0), 0) as Cents)
    : null;

/**
 * The segmented switch. _Chaque paiement_ starts from the even split of the
 * total (or empty fields), one per month; back to _Nombre de mois_ the total
 * keeps the payments' sum.
 */
export function setInstalmentMode(
  form: InstalmentForm,
  mode: InstalmentMode,
): InstalmentForm {
  if (mode === form.mode) return form;
  if (mode === "count") return { ...form, mode };
  const count = readInt(form.count);
  const split = evenSplit(form.total, count);
  const n = count !== null && !Number.isNaN(count) ? Math.min(count, 120) : 0;
  const payments: (Cents | null)[] =
    split ?? Array.from({ length: n }, () => null);
  return { ...form, mode, payments, total: sum(payments) ?? form.total };
}

/** _Nombre de mois_: in _Chaque paiement_ it adds empty months or drops the last ones. */
export function setInstalmentCount(
  form: InstalmentForm,
  count: string,
): InstalmentForm {
  if (form.mode === "count") return { ...form, count };
  const n = readInt(count);
  if (n === null || Number.isNaN(n)) return { ...form, count };
  const length = Math.min(n, 120);
  const payments = Array.from({ length }, (_, i) => form.payments[i] ?? null);
  return { ...form, count, payments, total: sum(payments) };
}

/** One month's payment; the total is their sum (plan.md: "the total updates from them"). */
export function setInstalmentPayment(
  form: InstalmentForm,
  index: number,
  amount: Cents | null,
): InstalmentForm {
  const payments = form.payments.map((p, i) => (i === index ? amount : p));
  return { ...form, payments, total: sum(payments) };
}

/** The preview under the fields (pencil), null until it can say something. */
export function instalmentFormPreview(
  form: InstalmentForm,
  months?: readonly MonthKey[],
): string | null {
  if (form.total === null) return null;
  if (form.mode === "payments") {
    const payments = form.payments;
    if (payments.some((p) => p === null)) return null;
    return instalmentPreview(
      {
        total: form.total,
        payments: payments as Cents[],
        firstMonth: form.firstMonth,
      },
      months,
    );
  }
  const count = readInt(form.count);
  if (count === null || Number.isNaN(count)) return null;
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
  | { ok: true; body: InstalmentRequest }
  | { ok: false; errors: InstalmentErrors };

/** The fields in the dialog's order, for focus on an invalid submit. */
export const INSTALMENT_FIELDS: readonly InstalmentField[] = [
  "name",
  "total",
  "count",
  "payments",
  "dueDay",
  "groupId",
];

/**
 * Every field checked at once (on submit), then the body. `id` is made once
 * per dialog: a retry after a lost answer finds the line the first one made.
 */
export function validateInstalmentForm(
  form: InstalmentForm,
  id: Id,
): InstalmentValidation {
  const errors: InstalmentErrors = {};
  const name = form.name.trim();
  if (name === "") errors.name = SCHEMA_MESSAGES.lineName;
  if (form.total === null) {
    errors.total = form.totalError ?? SCHEMA_MESSAGES.amountMissing;
  }
  const count = readInt(form.count);
  if (count === null || Number.isNaN(count) || count < 1) {
    errors.count = SCHEMA_MESSAGES.instalmentCountMin;
  }
  if (form.mode === "payments" && form.payments.some((p) => p === null)) {
    errors.payments = SCHEMA_MESSAGES.amountMissing;
  }
  const day = readInt(form.dueDay);
  if (day === null || Number.isNaN(day) || day < 1 || day > 31) {
    errors.dueDay = SCHEMA_MESSAGES.dayOutOfRange;
  }
  if (form.groupId === "") errors.groupId = SCHEMA_MESSAGES.invalidRequest;
  // A split the schedule can't make (2,00 € in 120): the dialog offers no
  // preview, and the server would answer 400 (Phase 4 Decisions).
  if (
    !errors.total &&
    !errors.count &&
    form.mode === "count" &&
    instalmentFormPreview(form) === null
  ) {
    errors.count = SCHEMA_MESSAGES.invalidRequest;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const body: InstalmentRequest = {
    id,
    name,
    groupId: form.groupId as Id,
    total: form.total as Cents,
    ...(form.mode === "payments"
      ? { payments: form.payments as Cents[] }
      : { count: count as number }),
    firstMonth: form.firstMonth,
    dueDay: day as number,
    accountId: (form.accountId ?? null) as Id | null,
  };
  // The shared schema's own rules (two payments at least, the sum): its
  // first message on the count.
  const parsed = instalmentRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0] === "name" ? "name" : "count";
    return {
      ok: false,
      errors: { [field]: issue?.message ?? SCHEMA_MESSAGES.invalidRequest },
    };
  }
  return { ok: true, body };
}
