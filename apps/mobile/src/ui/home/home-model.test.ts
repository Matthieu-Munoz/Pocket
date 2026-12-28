import type { BootstrapResponse, DueItem, MonthInput } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { monthInputFor } from "@/data/month-input";
import type { QueueContext } from "@/data/queue";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids, month, tid } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import {
  countsForText,
  homeContext,
  moveSheetInput,
  setupPrompt,
  validateDefaults,
} from "./home-model";

// Home on the phone (plan 2026-12-09, Task MH1): the engine over the cache,
// worded by the home-shared helpers. Golden figures on Thursday 10 December
// 2026: 785,65 €; a queued 42,50 € expense → 743,15 €; then Électricité
// validated at 71,20 € → 739,95 €.
const DEC = month("2026-12");
const _JAN = month("2027-01");
const NOV = month("2026-11");
const TODAY = date("2026-12-10");

function _context(b: BootstrapResponse): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(b.transactions.map((t) => t.id)),
    newId: () => tid(`a${++n}`),
    now: "2026-12-10T09:00:00.000Z",
  };
}

function local(
  queue: (b: BootstrapResponse) => ReturnType<typeof emptyQueue> = () =>
    emptyQueue(),
): LocalData {
  const b = bootstrapFixture();
  return applyQueue(b, queue(b));
}

describe("validateDefaults", () => {
  const item = (over: Partial<DueItem>): DueItem => ({
    lineId: ids.lines.electricite,
    kind: "bill",
    month: DEC,
    dueDate: TODAY,
    planned: 6800,
    actual: null,
    status: "due",
    automatic: false,
    transactionId: null,
    ...over,
  });

  it("prefills the planned amount, the due date and the line's account", () => {
    const data = local();
    const d = validateDefaults(item({}), homeContext(data, TODAY));
    expect(d.amount).toBe(6800);
    expect(d.date).toBe(TODAY);
    expect(d.accountId).toBeTruthy();
    expect(d.planned).toBe("Prévu : 68 €");
  });

  it("a pot-paid bill is validated from its pot (the line's: the sheet doesn't change it)", () => {
    const data = local();
    const d = validateDefaults(
      item({
        lineId: ids.lines.assuranceAuto,
        month: month("2027-07"),
        dueDate: date("2027-07-30"),
        planned: 35000,
        status: "upcoming",
      }),
      homeContext(data, TODAY),
    );
    expect(d.pot).toEqual({
      id: ids.pots.provision,
      name: "Provision assurance auto",
      label: "Payé avec la poche Provision assurance auto",
    });
    expect(validateDefaults(item({}), homeContext(data, TODAY)).pot).toBeNull();
  });

  it("never defaults an upcoming payment to an archived payer", () => {
    const ctx = homeContext(local(), TODAY);
    const id = validateDefaults(item({}), ctx).accountId;
    if (!id) throw new Error("Missing default");
    const accounts = ctx.accounts.map((a) =>
      a.id === id ? { ...a, archivedAt: "2026-12-10T09:00:00.000Z" } : a,
    );
    expect(
      validateDefaults(item({}), { ...ctx, accounts, defaultAccountId: id })
        .accountId,
    ).toBeNull();
    const fallback = accounts.find((a) => !a.archivedAt && a.kind !== "loan");
    if (!fallback) throw new Error("Missing active payer");
    expect(
      validateDefaults(item({}), {
        ...ctx,
        accounts,
        defaultAccountId: fallback.id,
      }).accountId,
    ).toBeNull();
  });
  it("dates an early validation today", () => {
    const data = local();
    const d = validateDefaults(
      item({ dueDate: date("2026-12-28"), status: "upcoming" }),
      homeContext(data, TODAY),
    );
    expect(d.date).toBe(TODAY);
  });

  it("says which month it counts for when the date falls in another", () => {
    const data = local();
    const ctx = homeContext(data, date("2026-12-07"));
    const nov = item({ month: NOV, dueDate: date("2026-11-28") });
    const d = validateDefaults(nov, ctx);
    expect(d.date).toBe("2026-11-28");
    expect(countsForText(nov, d.date, ctx)).toBeNull();
    expect(countsForText(nov, date("2026-12-07"), ctx)).toBe(
      "Compte pour novembre",
    );
  });
});

describe("moveSheetInput", () => {
  it("offers Cadeaux first for Sorties' 20 € and Provision assurance auto as savings", () => {
    const data = local();
    const input = monthInputFor(data, DEC, TODAY) as MonthInput;
    const sheet = moveSheetInput(input, homeContext(data, TODAY), {
      lineId: ids.lines.sorties,
      amount: 2000,
    });
    expect(sheet.view.title).toBe("Rattraper 20 €");
    expect(sheet.view.subtitle).toBe("Sur quelle ligne les prendre ?");
    expect(sheet.view.spending?.rows[0]?.name).toBe("Cadeaux");
    expect(sheet.view.savings?.rows.map((r) => r.name)).toEqual([
      "Provision assurance auto",
    ]);
    expect(sheet.view.button).toBe("Prendre 20 € sur Cadeaux");
  });

  it("offers the lines with room, then savings, for a short month", () => {
    const data = local();
    const input = monthInputFor(data, DEC, TODAY) as MonthInput;
    const sheet = moveSheetInput(input, homeContext(data, TODAY), {
      lineId: null,
      amount: 4800,
    });
    expect(sheet.view.title).toBe("Trouver 48 €");
    expect(sheet.view.spending?.rows[0]?.name).toBe("Cadeaux");
    expect(sheet.view.button).toBe("Prendre 48 € sur Cadeaux");
  });
});

describe("setupPrompt (home.md § States: Empty, before setup)", () => {
  it("is null once setup is done", () => {
    const data = local();
    expect(setupPrompt(data.settings)).toBeNull();
  });

  it("starts setup when it never started", () => {
    const data = local();
    const settings = {
      ...data.settings,
      setupStep: "start-day" as const,
      setupDoneAt: null,
    };
    expect(setupPrompt(settings)).toEqual({
      begun: false,
      target: "/setup/start-day",
    });
  });

  it("left on step 1, it hasn't begun: nothing is saved", () => {
    const { settings } = local();
    const left = { ...settings, setupStep: null, setupDoneAt: null };
    expect(setupPrompt(left)).toEqual({
      begun: false,
      target: "/setup/start-day",
    });
  });

  it("resumes a setup left halfway", () => {
    const data = local();
    const settings = {
      ...data.settings,
      setupStep: "groups" as const,
      setupDoneAt: null,
    };
    expect(setupPrompt(settings)).toEqual({
      begun: true,
      // An old step opens the plan's (onboarding round, decision 10).
      target: "/setup/lines",
    });
  });
});
