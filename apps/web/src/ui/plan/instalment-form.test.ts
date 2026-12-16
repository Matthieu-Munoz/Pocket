import {
  type Cents,
  type Id,
  type MonthKey,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  emptyInstalmentForm,
  type InstalmentForm,
  instalmentFormPreview,
  setInstalmentCount,
  setInstalmentMode,
  setInstalmentPayment,
  validateInstalmentForm,
} from "./instalment-form";

const DEC = "2026-12" as MonthKey;
const ID = "00000000-0000-7000-8000-0000000000a1" as Id;
const G = exampleIds.groups;
const A = exampleIds.accounts;

/** French typography spaces read as plain spaces. */
const plain = (s: string | null) => s?.replace(/[  ]/g, " ") ?? null;

const start = emptyInstalmentForm({
  current: DEC,
  groups: exampleWorld.groups,
  defaultAccountId: A.compteCourant,
});

const ordinateur: InstalmentForm = {
  ...start,
  name: "Ordinateur",
  total: 89999,
  count: "4",
  firstMonth: "2027-01" as MonthKey,
  dueDay: "8",
};

describe("emptyInstalmentForm (plan.md § Instalment purchase)", () => {
  it("a purchase tested in three is filled in: its name is left to give", () => {
    const form = emptyInstalmentForm({
      current: start.firstMonth,
      groups: [],
      defaultAccountId: null,
      prefill: { total: 60000 as Cents, count: 3, dueDay: 10 },
    });
    expect(form).toMatchObject({
      name: "",
      mode: "count",
      total: 60000,
      count: "3",
      dueDay: "10",
    });
  });

  it("counts months from this one, in the Prêts group, on the default account", () => {
    expect(start).toMatchObject({
      mode: "count",
      firstMonth: DEC,
      groupId: G.prets,
      accountId: A.compteCourant,
    });
  });
});

describe("the preview (pots-shared's instalmentPreview)", () => {
  it("899,99 € in 4 from janvier: the uneven last payment", () => {
    expect(plain(instalmentFormPreview(ordinateur))).toBe(
      "4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027",
    );
  });

  it("1 200 € in 4 from novembre 2026", () => {
    expect(
      plain(
        instalmentFormPreview({
          ...ordinateur,
          total: 120000,
          firstMonth: "2026-11" as MonthKey,
        }),
      ),
    ).toBe("4 paiements de 300 €, de novembre 2026 à février 2027");
  });

  it("nothing to show until the total and the count are there", () => {
    expect(instalmentFormPreview(start)).toBe(null);
    expect(instalmentFormPreview({ ...ordinateur, count: "" })).toBe(null);
  });
});

describe("_Chaque paiement_: one amount per month, the total follows", () => {
  const each = setInstalmentMode(ordinateur, "payments");

  it("starts from the even split", () => {
    expect(each.payments).toEqual([22500, 22500, 22500, 22499]);
    expect(each.total).toBe(89999);
  });

  it("an amount typed changes the total", () => {
    const edited = setInstalmentPayment(
      setInstalmentPayment(each, 3, 25000),
      0,
      30000,
    );
    expect(edited.total).toBe(30000 + 22500 + 22500 + 25000);
  });

  it("the count adds or drops months", () => {
    expect(setInstalmentCount(each, "5").payments).toHaveLength(5);
    expect(setInstalmentCount(each, "2").payments).toEqual([22500, 22500]);
  });
});

describe("validateInstalmentForm", () => {
  it("the count mode's body", () => {
    expect(validateInstalmentForm(ordinateur, ID)).toEqual({
      ok: true,
      body: {
        id: ID,
        name: "Ordinateur",
        groupId: G.prets,
        total: 89999,
        count: 4,
        firstMonth: "2027-01",
        dueDay: 8,
        accountId: A.compteCourant,
      },
    });
  });

  it("the payments mode's body", () => {
    const each = setInstalmentPayment(
      setInstalmentMode(
        { ...ordinateur, total: 120000, firstMonth: "2026-11" as MonthKey },
        "payments",
      ),
      3,
      25000,
    );
    const result = validateInstalmentForm(each, ID);
    expect(result.ok && result.body).toMatchObject({
      total: 115000,
      payments: [30000, 30000, 30000, 25000],
    });
    expect(result.ok && "count" in result.body).toBe(false);
  });

  it("every missing value says so on its field", () => {
    const result = validateInstalmentForm(
      { ...start, count: "0", dueDay: "40" },
      ID,
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual({
      name: SCHEMA_MESSAGES.lineName,
      total: SCHEMA_MESSAGES.amountMissing,
      count: SCHEMA_MESSAGES.instalmentCountMin,
      dueDay: SCHEMA_MESSAGES.dayOutOfRange,
    });
  });

  it("a split the ceil rule can't honour is refused on the count", () => {
    const result = validateInstalmentForm(
      { ...ordinateur, total: 200, count: "120" },
      ID,
    );
    expect(!result.ok && result.errors.count).toBe(
      SCHEMA_MESSAGES.invalidRequest,
    );
  });
});
