import {
  type BootstrapResponse,
  type DueItem,
  type MonthInput,
  pendingTransfersKey,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { monthInputFor } from "@/data/month-input";
import {
  enqueueUpsert,
  enqueueValidate,
  type QueueContext,
} from "@/data/queue";
import { emptyQueue } from "@/data/storage";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import {
  countsForText,
  dismissBanner,
  heroAction,
  homeBanner,
  homeContext,
  homeModel,
  moveSheetInput,
  NONE_DISMISSED,
  setupPrompt,
  summaryFromInput,
  validateDefaults,
} from "./home-model";

// Home on the phone (plan 2026-12-09, Task MH1): the engine over the cache,
// worded by the home-shared helpers. Golden figures on Thursday 10 December
// 2026: 785,65 €; a queued 42,50 € expense → 743,15 €; then Électricité
// validated at 71,20 € → 739,95 €.
const DEC = month("2026-12");
const JAN = month("2027-01");
const NOV = month("2026-11");
const TODAY = date("2026-12-10");

function context(b: BootstrapResponse): QueueContext {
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

function model(data: LocalData, m = DEC, today = TODAY) {
  const input = monthInputFor(data, m, today) as MonthInput;
  return homeModel(summaryFromInput(input, today), homeContext(data, today));
}

const withExpense = (b: BootstrapResponse) =>
  enqueueUpsert(
    emptyQueue(),
    tid(1),
    upsertBody({ amount: 4250, lineId: ids.lines.courses, description: null }),
    context(b),
  );

const withExpenseAndValidate = (b: BootstrapResponse) =>
  enqueueValidate(
    withExpense(b),
    {
      lineId: ids.lines.electricite,
      month: DEC,
      amount: 7120,
      accountId: ids.accounts.compteCourant,
      date: TODAY,
      transactionId: tid(2),
    },
    context(b),
  );

describe("summaryFromInput", () => {
  it("answers the server's bundle for the example world's December", () => {
    const data = local();
    const input = monthInputFor(data, DEC, TODAY) as MonthInput;
    const s = summaryFromInput(input, TODAY);
    expect(s.month).toBe(DEC);
    expect(s.status).toBe("open");
    expect(s.current).toBe(true);
    expect(s.today).toBe(TODAY);
    expect(s.figures.leftToSpend).toBe(78565);
    expect(s.figures.forecast).toBe(50785);
    expect(s.figures.perDay).toBe(1953);
    expect(s.figures.leftThisWeek).toBe(7813);
    expect(s.unplanned).toEqual({ amount: 4250, count: 3 });
    expect(s.close).toBeNull();
  });

  it("marks novembre closed with its close, and janvier as a later month", () => {
    const data = local();
    const nov = summaryFromInput(
      monthInputFor(data, NOV, TODAY) as MonthInput,
      TODAY,
    );
    expect(nov.status).toBe("closed");
    expect(nov.close?.month).toBe(NOV);
    expect(nov.current).toBe(false);
    const jan = summaryFromInput(
      monthInputFor(data, JAN, TODAY) as MonthInput,
      TODAY,
    );
    expect(jan.status).toBe("open");
    expect(jan.current).toBe(false);
  });
});

describe("homeModel", () => {
  it("shows the golden hero, per day and this week", () => {
    const m = model(local());
    expect(m.kind).toBe("current");
    expect(m.hero.text).toBe("785,65 €");
    expect(m.hero.look).toBe("swipe");
    expect(m.hero.summary?.perDay).toBe("19,53 €");
    expect(m.hero.summary?.week).toBe("78,13 €");
  });

  it("lists the spending lines in plan order (group, then line) with their groups", () => {
    const m = model(local());
    expect(m.lines.map((r) => r.view.name)).toEqual([
      "Courses",
      "Carburant",
      "Sorties",
      "Coiffeur",
      "Animaux",
      "Cadeaux",
    ]);
    const sorties = m.lines.find((r) => r.view.name === "Sorties");
    expect(sorties?.view.move).toBe(2000);
    expect(sorties?.group?.id).toBeDefined();
    expect(m.lines[0]?.view.weekLabel).toBe("Cette semaine");
  });

  it("lists what is still due, by due date, without settled items", () => {
    const m = model(local());
    const names = m.upcoming.map((r) => r.view.name);
    expect(names[0]).toBe("Électricité");
    expect(names).toContain("Provision assurance auto");
    expect(names).not.toContain("Loyer");
    expect(m.upcoming[0]?.view.validate).toBe(true);
    for (const row of m.upcoming)
      expect(["due", "upcoming"]).toContain(row.item.status);
    expect(m.nothingDue).toBe(false);
  });

  it("shows hors plan with its count", () => {
    const m = model(local());
    expect(m.unplanned.visible).toBe(true);
    expect(m.unplanned.meta).toBe("3 dépenses");
    expect(m.unplanned.amount).toBe("42,50 €");
  });

  it("moves to 743,15 € after a queued 42,50 € expense, then 739,95 € after Électricité at 71,20 €", () => {
    expect(model(local(withExpense)).hero.text).toBe("743,15 €");
    const after = model(local(withExpenseAndValidate));
    expect(after.hero.text).toBe("739,95 €");
    expect(after.upcoming.map((r) => r.view.name)).not.toContain("Électricité");
  });

  it("gives a future month its planned margin and no breakdown", () => {
    const m = model(local(), JAN);
    expect(m.kind).toBe("future");
    expect(m.hero.look).toBe("pencil");
    expect(m.hero.label).toBe("Marge prévue");
    expect(m.breakdown).toBeNull();
    expect(m.lines.every((r) => r.view.bar === null)).toBe(true);
  });

  it("gives a closed month its leftover and no À venir", () => {
    const m = model(local(), NOV);
    expect(m.kind).toBe("closed");
    expect(m.hero.label).toBe("Reste du mois");
    expect(m.upcoming).toEqual([]);
    expect(m.showUpcoming).toBe(false);
    expect(m.breakdown).toBeNull();
  });

  it("has the breakdown for the current month", () => {
    const m = model(local());
    expect(m.breakdown?.rows.map((r) => r.key)).toContain("left");
    expect(m.breakdown?.perDay).toBe("785,65 € pour 26 jours");
  });
});

// Audit round, Task MM2 (home.md § States _Negative_; audit M1): a negative
// current month names its biggest contributor, the line most over its plan
// or hors plan when its total is larger, through the shared `heroView`.
describe("the negative hero's biggest contributor (M1)", () => {
  const spend =
    (lineId: (typeof ids.lines)[keyof typeof ids.lines] | null) =>
    (b: BootstrapResponse) =>
      enqueueUpsert(
        emptyQueue(),
        tid(1),
        upsertBody({ amount: 90000, lineId, description: null }),
        context(b),
      );
  const plain = (s: string | null | undefined) =>
    s?.replace(/[  ]/g, " ") ?? null;

  it("900 € hors plan on 10 December: _114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan._", () => {
    const { hero } = model(local(spend(null)));
    expect(plain(hero.text)).toBe("−114,35 €");
    expect(plain(hero.sentence)).toBe(
      "114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan.",
    );
    expect(hero.contributor?.target).toBe("unplanned");
    expect(plain(hero.contributor?.text)).toBe("dont 942,50 € hors plan");
    expect(plain(hero.contributor?.spoken)).toBe("dont 942 euros 50 hors plan");
  });

  it("900 € on Sorties: Sorties is named, its own line", () => {
    const { hero } = model(local(spend(ids.lines.sorties)));
    expect(hero.contributor?.target).toBe(ids.lines.sorties);
    expect(plain(hero.contributor?.text)).toMatch(
      /^dont .+ € de plus que prévu sur Sorties$/,
    );
  });

  it("positive, past and future months name none", () => {
    expect(model(local()).hero.contributor).toBeNull();
    expect(model(local(spend(null)), JAN).hero.contributor).toBeNull();
    expect(model(local(), NOV).hero.contributor).toBeNull();
  });
});

describe("pots on Home (Phase 4: pot-paid bills, the banner, the pot rule)", () => {
  const potPaid = (b: BootstrapResponse) =>
    enqueueUpsert(
      emptyQueue(),
      tid(5),
      upsertBody({
        amount: 25000,
        lineId: null,
        description: "Hôtel",
        name: null,
        emoji: null,
        paidFromPotId: ids.pots.voyage,
        pendingTransferId: tid(6),
      }),
      context(b),
    );
  const provisionShort = (b: BootstrapResponse) =>
    enqueueUpsert(
      emptyQueue(),
      tid(7),
      upsertBody({
        amount: 15000,
        lineId: null,
        description: "Garage",
        name: null,
        emoji: null,
        paidFromPotId: ids.pots.provision,
        pendingTransferId: tid(8),
      }),
      context(b),
    );

  it("250 € paid from Voyage leaves the hero and Hors plan as they were", () => {
    const before = model(local());
    const after = model(local(potPaid));
    expect(after.hero.text).toBe(before.hero.text);
    expect(after.unplanned.amount).toBe(before.unplanned.amount);
    expect(after.unplanned.meta).toBe(before.unplanned.meta);
  });

  it("150 € from Provision (116,68 € in it): 33,32 € counts, in the hero and Hors plan", () => {
    const after = model(local(provisionShort));
    expect(after.hero.text).toBe("752,33\u00a0€");
    expect(after.unplanned.amount).toBe("75,82\u00a0€");
    expect(after.unplanned.meta).toBe("4 dépenses");
  });

  it("a pot-paid bill's upcoming row says which pot pays it", () => {
    const jul = model(local(), month("2027-07"));
    const row = jul.upcoming.find((r) => r.line.id === ids.lines.assuranceAuto);
    expect(row?.potNote).toBe("Payé avec la poche Provision assurance auto");
    expect(row?.spoken).toBe(
      `${row?.view.spoken.slice(0, -1)}, payé avec la poche Provision assurance auto.`,
    );
    const dec = model(local());
    expect(dec.upcoming.every((r) => r.potNote === null)).toBe(true);
  });

  it("the pending banner: one pot payment names its pot; a sync failure wins", () => {
    const data = local();
    const ctx = homeContext(data, TODAY);
    const shown = homeBanner(data, ctx, {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    expect(shown?.banner.headline).toBe("180 € à reprendre de la poche Voyage");
    expect(shown?.banner.action).toBe("Voir");
    expect(shown && dismissBanner(NONE_DISMISSED, shown)).toEqual({
      syncFailed: null,
      monthToClose: null,
      pending: pendingTransfersKey(data.pendingTransfers),
      checkIn: null,
    });
    const failed = homeBanner(data, ctx, {
      failed: 2,
      dismissed: NONE_DISMISSED,
    });
    expect(failed?.banner.kind).toBe("syncFailed");
  });

  it("✕ hides it until the transfers change", () => {
    const data = local();
    const ctx = homeContext(data, TODAY);
    const shown = homeBanner(data, ctx, {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    const dismissed = shown ? dismissBanner(NONE_DISMISSED, shown) : null;
    expect(dismissed).not.toBeNull();
    if (!dismissed) return;
    expect(homeBanner(data, ctx, { failed: 0, dismissed })).toBeNull();
    const more = local(potPaid);
    const again = homeBanner(more, homeContext(more, TODAY), {
      failed: 0,
      dismissed,
    });
    expect(again?.banner.headline).toBe("2 virements à faire");
  });

  it("one transfer: the banner carries its row, to settle it on Home (round 2, item 9)", () => {
    const data = local();
    const shown = homeBanner(data, homeContext(data, TODAY), {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    expect(shown?.row?.id).toBe(ids.pendingTransfers.voyageBilletsDeTrain);
    expect(shown?.row?.avatar.kind).toBe("pot");
    expect(shown?.row?.view.why).toBe(
      "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
    );
    expect(shown?.row?.view.spoken).toBe(
      "Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre.",
    );
  });

  it("several: no row, the total in pencil after the count", () => {
    const more = local(potPaid);
    const shown = homeBanner(more, homeContext(more, TODAY), {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    expect(shown?.row).toBeNull();
    expect(shown?.banner.pending?.total?.text).toBe("430 €");
    expect(shown?.banner.pending?.spoken).toBe(
      "2 virements à faire, 430 euros prévus",
    );
  });

  it("each banner keeps its own ✕: closing one never brings the other back (review)", () => {
    // 2 failed ops and Billets de train pending.
    const data = local();
    const ctx = homeContext(data, TODAY);
    let dismissed = NONE_DISMISSED;
    const close = () => {
      const shown = homeBanner(data, ctx, { failed: 2, dismissed });
      if (shown) dismissed = dismissBanner(dismissed, shown);
      return shown?.banner.kind ?? null;
    };
    expect(close()).toBe("syncFailed");
    expect(close()).toBe("pendingTransfers");
    // Same count, same transfers: neither comes back.
    expect(homeBanner(data, ctx, { failed: 2, dismissed })).toBeNull();
    // The count changes: the sync-failed banner is back, the pending one not.
    expect(homeBanner(data, ctx, { failed: 3, dismissed })?.banner.kind).toBe(
      "syncFailed",
    );
    // The failures clear: the pending one stays away until its set changes.
    expect(homeBanner(data, ctx, { failed: 0, dismissed })).toBeNull();
  });
});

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
      label: "Commencer",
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
      label: "Reprendre les premiers pas",
      target: "/setup/groups",
    });
  });
});

describe("the month to close (Phase 5, Task MC2)", () => {
  /** The seed with novembre reopened. */
  const reopened = (): LocalData => {
    const data = local();
    return {
      ...data,
      closes: data.closes.map((c) =>
        c.month === NOV ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" } : c,
      ),
    };
  };

  it("_Novembre est terminé_ beats the pending transfers; a sync failure beats it", () => {
    const data = reopened();
    const ctx = homeContext(data, TODAY);
    const shown = homeBanner(data, ctx, {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    expect(shown?.banner).toMatchObject({
      kind: "monthToClose",
      headline: "Novembre est terminé",
      supporting: "Clôture-le en 10 secondes.",
      action: "Clôturer",
      actionLabel: "Clôturer novembre",
    });
    expect(shown?.month).toBe(NOV);
    expect(
      homeBanner(data, ctx, { failed: 1, dismissed: NONE_DISMISSED })?.banner
        .kind,
    ).toBe("syncFailed");
  });

  it("✕ hides it for that month (until the app starts again); the pending banner then shows", () => {
    const data = reopened();
    const ctx = homeContext(data, TODAY);
    const shown = homeBanner(data, ctx, {
      failed: 0,
      dismissed: NONE_DISMISSED,
    });
    if (!shown) throw new Error("no banner");
    const dismissed = dismissBanner(NONE_DISMISSED, shown);
    expect(dismissed.monthToClose).toBe(NOV);
    expect(homeBanner(data, ctx, { failed: 0, dismissed })?.banner.kind).toBe(
      "pendingTransfers",
    );
  });

  it("all closed (the seed): no close banner", () => {
    const data = local();
    expect(
      homeBanner(data, homeContext(data, TODAY), {
        failed: 0,
        dismissed: NONE_DISMISSED,
      })?.banner.kind,
    ).toBe("pendingTransfers");
  });

  it("the hero's button: _Clôturer novembre_, _Voir la clôture_, _Voir les mois à venir_, none on the current month", () => {
    expect(heroAction("pastOpen", NOV, true)).toEqual({
      label: "Clôturer novembre",
      target: { kind: "close", month: NOV },
    });
    expect(heroAction("closed", NOV, true)).toEqual({
      label: "Voir la clôture",
      target: { kind: "close", month: NOV },
    });
    expect(heroAction("future", JAN, false)).toEqual({
      label: "Voir les mois à venir",
      target: { kind: "ahead", month: JAN },
    });
    expect(heroAction("current", DEC, false)).toBeNull();
  });
});

describe("the check-in banner (Phase 6, Task MCI2)", () => {
  const due = { week: date("2026-12-07"), spent: 18900 };

  it("_Le point de la semaine_ / _189 € dépensés cette semaine._ beats the pending transfers", () => {
    const data = local();
    const shown = homeBanner(data, homeContext(data, TODAY), {
      failed: 0,
      dismissed: NONE_DISMISSED,
      checkIn: due,
    });
    expect(shown?.banner).toMatchObject({
      kind: "checkIn",
      icon: "checklist",
      headline: "Le point de la semaine",
      supporting: "189 € dépensés cette semaine.",
      action: "Faire le point",
    });
    expect(shown?.slot).toBe("checkIn");
    expect(shown?.dismissKey).toBe("2026-12-07");
  });

  it("a sync failure beats it", () => {
    const data = local();
    expect(
      homeBanner(data, homeContext(data, TODAY), {
        failed: 1,
        dismissed: NONE_DISMISSED,
        checkIn: due,
      })?.banner.kind,
    ).toBe("syncFailed");
  });

  it("✕ hides it for that week (until the app starts again); the pending banner then shows", () => {
    const data = local();
    const ctx = homeContext(data, TODAY);
    const shown = homeBanner(data, ctx, {
      failed: 0,
      dismissed: NONE_DISMISSED,
      checkIn: due,
    });
    if (!shown) throw new Error("no banner");
    const dismissed = dismissBanner(NONE_DISMISSED, shown);
    expect(dismissed.checkIn).toBe("2026-12-07");
    expect(
      homeBanner(data, ctx, { failed: 0, dismissed, checkIn: due })?.banner
        .kind,
    ).toBe("pendingTransfers");
    // Another week's banner shows again.
    expect(
      homeBanner(data, ctx, {
        failed: 0,
        dismissed,
        checkIn: { week: date("2026-12-14"), spent: 0 },
      })?.banner.kind,
    ).toBe("checkIn");
  });

  it("no check-in due: the next banner", () => {
    const data = local();
    expect(
      homeBanner(data, homeContext(data, TODAY), {
        failed: 0,
        dismissed: NONE_DISMISSED,
        checkIn: null,
      })?.banner.kind,
    ).toBe("pendingTransfers");
  });
});
