// The check-in's model on the phone (Phase 6 plan, Task MCI1/MCI2): which
// week it reviews, Home's banner from the cache (Review Focus 1), and the
// page's figures and words on the example week (Review Focus 2: 189,00 €,
// Courses 34,50 € sur 35 €, Pharmacie and Boulangerie, Netflix and Prêt
// étudiant, 500,45 €, 21,75 € par jour, Compte courant from the bootstrap's
// default account).
import {
  type BootstrapResponse,
  budgetMonthRange,
  type CheckIn,
  type IsoDate,
  type MonthKey,
  type Transaction,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localWeekReview } from "@/data/checkin";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, month, tid } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import {
  balanceStep,
  checkInView,
  clockOn,
  homeCheckIn,
  homeCheckInAt,
  monthLine,
  otherLineSections,
  reviewDay,
  unplannedRow,
  withHeld,
} from "./checkin-model";

const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");

function row(
  n: number,
  fields: Partial<Transaction> &
    Pick<Transaction, "amount" | "date" | "accountId">,
): Transaction {
  const at = `${fields.date}T17:00:00.000Z`;
  return {
    id: tid(`e${n}`),
    createdAt: at,
    updatedAt: at,
    type: "expense",
    countsFor: DEC,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...fields,
  };
}

/** What weekly-check-in.md § The example adds to the fixture's week. */
const ADDED: Transaction[] = [
  row(1, {
    amount: 1250,
    date: date("2026-12-11"),
    accountId: X.accounts.carteTitresRestaurant,
    lineId: X.lines.courses,
  }),
  row(2, {
    amount: 420,
    date: date("2026-12-12"),
    accountId: X.accounts.especes,
    name: "Boulangerie",
    emoji: "🥖",
  }),
  row(3, {
    amount: 7120,
    date: date("2026-12-11"),
    accountId: X.accounts.compteCourant,
    lineId: X.lines.electricite,
    source: "due",
    occurrenceMonth: DEC,
  }),
  row(4, {
    amount: 1599,
    date: date("2026-12-12"),
    accountId: X.accounts.compteCourant,
    lineId: X.lines.telephone,
    source: "due",
    occurrenceMonth: DEC,
  }),
];

/** The phone's data after a bootstrap on `today` with the example week. */
function phone(
  today: IsoDate = SUNDAY,
  change?: (b: BootstrapResponse) => void,
): LocalData {
  const b = bootstrapFixture();
  b.today = today;
  b.transactions = [...b.transactions, ...ADDED];
  // The server's balance on Sunday: Thursday's 1 482,35 € − 71,20 − 15,99.
  b.accounts = b.accounts.map((a) =>
    a.id === X.accounts.compteCourant ? { ...a, balance: 139516 } : a,
  );
  change?.(b);
  return applyQueue(b, emptyQueue());
}

const done = (week: string): CheckIn => ({
  id: tid(`c${week}`),
  week: date(week),
  doneAt: "2026-12-13T18:05:00.000Z",
  createdAt: "2026-12-13T18:05:00.000Z",
  updatedAt: "2026-12-13T18:05:00.000Z",
});

describe("clockOn (a pinned today keeps the device's time of day, in Paris)", () => {
  it("the same day: the clock itself", () => {
    const now = new Date("2026-12-13T18:05:00.000Z");
    expect(clockOn(SUNDAY, now)).toBe(now);
  });

  it("another day: the pinned day at now's Paris time", () => {
    // Friday 11 December 19:05 Paris, pinned to Sunday 13.
    const now = new Date("2026-12-11T18:05:30.000Z");
    expect(clockOn(SUNDAY, now).toISOString()).toBe("2026-12-13T18:05:30.000Z");
  });
});

describe("reviewDay (which week the page opens on)", () => {
  const data = phone();
  it("`?week=` names any day of the week to review", () => {
    expect(reviewDay("2026-12-09", data, SUNDAY)).toBe("2026-12-09");
  });

  it("no param (or a broken one): the week checkInWeek picks", () => {
    expect(reviewDay(undefined, data, SUNDAY)).toBe("2026-12-07");
    expect(reviewDay("demain", data, SUNDAY)).toBe("2026-12-07");
  });

  it("Monday reviews last week if it isn't done, else this week", () => {
    const monday = date("2026-12-14");
    expect(reviewDay(undefined, phone(monday), monday)).toBe("2026-12-07");
    const doneData = phone(monday, (b) => {
      b.checkIns = [done("2026-12-07")];
    });
    expect(reviewDay(undefined, doneData, monday)).toBe("2026-12-14");
  });

  it("setup's own Monday reviews the week it starts, not the one before Pocket (F1-2)", () => {
    const monday = date("2026-12-14");
    const setUpToday = phone(monday, (b) => {
      b.settings = { ...b.settings, setupDoneAt: "2026-12-14T09:00:00.000Z" };
    });
    expect(reviewDay(undefined, setUpToday, monday)).toBe("2026-12-14");
  });
});

// Home open across midnight (review fix): the banner's day is the ticking
// clock's, not a `today` read when Home last rendered. With a stale Sunday,
// Monday 00:01 read as Sunday 00:01 (before 19:00) and the banner went; with
// a stale Monday, Tuesday 00:01 read as Monday 00:01 and last week's stayed.
describe("homeCheckInAt (the banner at the clock's minute, its own day)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("release build: Sunday 23:58 → Monday 00:01 keeps the banner", () => {
    vi.stubGlobal("__DEV__", false);
    const data = phone(SUNDAY);
    expect(
      homeCheckInAt(data, new Date("2026-12-13T22:58:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
    expect(
      homeCheckInAt(data, new Date("2026-12-13T23:01:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
  });

  it("release build: Monday 23:59 → Tuesday 00:01 takes it away", () => {
    vi.stubGlobal("__DEV__", false);
    const data = phone(date("2026-12-14"));
    expect(
      homeCheckInAt(data, new Date("2026-12-14T22:59:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
    expect(
      homeCheckInAt(data, new Date("2026-12-14T23:01:00.000Z")),
    ).toBeNull();
  });

  it("dev build: a pinned day stays pinned, the time of day still ticks", () => {
    vi.stubGlobal("__DEV__", true);
    vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", "2026-12-13");
    const data = phone(SUNDAY);
    // 18:59 and 19:05 Paris on a later real day, read on the pinned Sunday.
    expect(
      homeCheckInAt(data, new Date("2027-01-05T17:59:00.000Z")),
    ).toBeNull();
    expect(
      homeCheckInAt(data, new Date("2027-01-05T18:05:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
  });
});

describe("homeCheckIn (Home's banner from the cache, Review Focus 1)", () => {
  it("Sunday 18:59 (before the 19:00 reminder): none", () => {
    expect(
      homeCheckIn(phone(), SUNDAY, new Date("2026-12-13T17:59:00.000Z")),
    ).toBeNull();
  });

  it("Sunday 19:05: the week ending today, with what it spent (189 €)", () => {
    expect(
      homeCheckIn(phone(), SUNDAY, new Date("2026-12-13T18:05:00.000Z")),
    ).toEqual({ week: "2026-12-07", spent: 18900 });
  });

  it("Monday 23:59: still last week's", () => {
    const monday = date("2026-12-14");
    expect(
      homeCheckIn(phone(monday), monday, new Date("2026-12-14T22:59:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
  });

  it("Tuesday 00:00: gone", () => {
    const tuesday = date("2026-12-15");
    expect(
      homeCheckIn(
        phone(tuesday),
        tuesday,
        new Date("2026-12-14T23:00:00.000Z"),
      ),
    ).toBeNull();
  });

  it("done (the server's, or a queued Terminer): gone", () => {
    const data = phone(SUNDAY, (b) => {
      b.checkIns = [done("2026-12-07")];
    });
    expect(
      homeCheckIn(data, SUNDAY, new Date("2026-12-13T18:05:00.000Z")),
    ).toBeNull();
  });

  it("follows the reminder's own day and time, even when the reminder is off", () => {
    const data = phone(SUNDAY, (b) => {
      b.settings = {
        ...b.settings,
        reminders: {
          ...b.settings.reminders,
          weeklyEnabled: false,
          weeklyDay: 6,
          weeklyTime: "10:00",
        },
      };
    });
    const saturday = date("2026-12-12");
    expect(
      homeCheckIn(data, saturday, new Date("2026-12-12T09:00:00.000Z")),
    ).toMatchObject({ week: "2026-12-07" });
  });

  it("before setup is done: none", () => {
    const data = phone(SUNDAY, (b) => {
      b.settings = { ...b.settings, setupDoneAt: null, setupStep: "accounts" };
    });
    expect(
      homeCheckIn(data, SUNDAY, new Date("2026-12-13T18:05:00.000Z")),
    ).toBeNull();
  });

  it("a pinned day (the emulator): the device's time of day on that day", () => {
    // Real clock Friday 19:05; pinned to Sunday: Sunday 19:05.
    expect(
      homeCheckIn(phone(), SUNDAY, new Date("2026-12-11T18:05:00.000Z")),
    ).toEqual({ week: "2026-12-07", spent: 18900 });
  });
});

describe("checkInView (the example week, Sunday 13 December 19:05)", () => {
  const data = phone();
  const review = localWeekReview(data, SUNDAY);
  if (!review) throw new Error("no review");
  const view = checkInView(review, data, SUNDAY);

  it("the title and the week", () => {
    expect(view.title).toBe("Le point de la semaine");
    expect(view.subtitle).toBe("Semaine du 7 déc.");
    expect(view.doneText).toBeNull();
    expect(view.button).toBe("Terminer");
  });

  it("Cette semaine: 189,00 € dépensés du lundi 7 au dimanche 13 décembre", () => {
    expect(view.total).toEqual({
      spent: 18900,
      range: "dépensés du lundi 7 au dimanche 13 décembre",
      spoken:
        "Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre.",
    });
    expect(view.nothingSpent).toBeNull();
  });

  it("the weekly line: Courses 34,50 € sur 35 €, no month line nor move", () => {
    const courses = view.lines.find((l) => l.line.id === X.lines.courses);
    expect(courses?.view.trailing.text).toBe("34,50 €");
    expect(courses?.view.plan).toBe("sur 35 €");
    expect(courses?.view.monthLine).toBeNull();
    expect(courses?.view.weekLabel).toBeNull();
    expect(courses?.view.move).toBeNull();
    expect(courses?.view.bar).toEqual({
      spent: 3450,
      planned: 3500,
      carried: 0,
    });
    expect(courses?.view.spoken).not.toContain("Ce mois-ci");
  });

  it("the month in one line: Reste à dépenser en décembre 500,45 € (765,75 − 265,30 encore prévus), ÷ 23 = 21,75 € par jour jusqu’au 4 janvier", () => {
    expect(view.month).toEqual({
      title: "Reste à dépenser en décembre",
      leftToSpend: 50045,
      perDay: "21,75 € par jour jusqu’au 4 janvier",
      // TalkBack hears the figures in words (10-accessibility § Money).
      spoken:
        "Reste à dépenser en décembre, 500 euros 45. 21 euros 75 par jour jusqu’au 4 janvier.",
    });
  });

  it("a short month: Il manque, alone; nothing left or the last day: no pace", () => {
    const line = (forecast: number, perDay: number) =>
      monthLine(
        {
          month: "2026-12" as MonthKey,
          leftToSpend: forecast,
          forecast,
          perDay,
          monthEnd: "2027-01-04" as IsoDate,
        },
        null,
      );
    expect(line(-5215, 0)).toEqual({
      title: "Il manque 52,15\u00a0€ en décembre",
      leftToSpend: null,
      perDay: null,
      spoken: "Il manque 52 euros 15 en décembre.",
    });
    expect(line(0, 0)).toEqual({
      title: "Reste à dépenser en décembre",
      leftToSpend: 0,
      perDay: null,
      spoken: "Reste à dépenser en décembre, 0 euro.",
    });
    expect(line(50045, 50045).perDay).toBeNull();
  });

  it("La semaine prochaine: Netflix and Prêt étudiant", () => {
    expect(view.nextWeek.map((r) => r.line.name).sort()).toEqual([
      "Netflix",
      "Prêt étudiant",
    ]);
  });

  it("the seed's late change on novembre is the only note; no month ended this week", () => {
    expect(view.notes).toEqual([
      "Novembre modifié après clôture\u00a0: −12\u00a0€ reportés sur décembre.",
    ]);
    expect(view.monthEnded).toBeNull();
  });

  it("nothing spent: _Rien dépensé cette semaine._", () => {
    const quiet = checkInView({ ...review, spent: 0 }, data, SUNDAY);
    expect(quiet.nothingSpent).toBe("Rien dépensé cette semaine.");
  });

  it("already done: _Fait dimanche à 19:05_ and _Fermer_", () => {
    const again = checkInView(
      { ...review, doneAt: "2026-12-13T18:05:00.000Z" },
      data,
      SUNDAY,
    );
    expect(again.doneText).toBe("Fait dimanche à 19:05");
    expect(again.button).toBe("Fermer");
  });

  it("a straddling week, a first week and a late change are notes", () => {
    const notes = checkInView(
      {
        ...review,
        straddle: [
          { month: DEC, start: date("2027-01-04"), end: date("2027-01-04") },
          {
            month: month("2027-01"),
            start: date("2027-01-05"),
            end: date("2027-01-10"),
          },
        ],
        firstWeek: date("2026-12-09"),
        lateChanges: [
          { fromMonth: month("2026-11"), intoMonth: DEC, amount: -1200 },
        ],
      },
      data,
      SUNDAY,
    ).notes;
    expect(notes).toEqual([
      "Le 4 janvier en décembre, du 5 au 10 en janvier.",
      "Depuis tes premiers pas, mercredi 9.",
      "Novembre modifié après clôture : −12 € reportés sur décembre.",
    ]);
  });

  it("a month that ended during the week: _Décembre est terminé._ with _Clôturer décembre_", () => {
    const tuesday = date("2027-01-05");
    const later = phone(tuesday);
    const r = localWeekReview(later, tuesday, date("2027-01-04"));
    if (!r) throw new Error("no review");
    expect(checkInView(r, later, tuesday).monthEnded).toEqual({
      month: DEC,
      text: "Décembre est terminé.",
      action: "Clôturer décembre",
    });
  });
});

describe("unplannedRow (Hors plan à ranger)", () => {
  const data = phone();
  const review = localWeekReview(data, SUNDAY);
  if (!review) throw new Error("no review");
  const [pharmacie, boulangerie] = review.unplanned;
  if (!pharmacie || !boulangerie) throw new Error("no rows");

  it("Pharmacie: its day, two spending lines as chips, its sentence", () => {
    const r = unplannedRow(pharmacie, data, SUNDAY);
    expect(r.text.primary).toBe("Pharmacie");
    expect(r.text.lines).toEqual([
      [
        {
          text: "Mercredi 9 décembre",
          icon: null,
          iconFirst: false,
          tone: "default",
        },
      ],
    ]);
    expect(r.chips).toHaveLength(2);
    for (const chip of r.chips) expect(chip.kind).toBe("spending");
    expect(r.spoken).toBe(
      `Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : ${r.chips[0]?.name}, ${r.chips[1]?.name}, Autre.`,
    );
  });

  it("Boulangerie, paid in Espèces: its name, and the account after the day", () => {
    const r = unplannedRow(boulangerie, data, SUNDAY);
    expect(r.text.primary).toBe("Boulangerie");
    expect(r.text.lines[0]?.[0]?.text).toBe("Samedi 12 décembre, Espèces");
    expect(r.text.avatar).toEqual({ kind: "unplanned", emoji: "🥖" });
  });
});

describe("balanceStep (the bootstrap's default account, not the engine's guess)", () => {
  it("Compte courant 1 395,16 €: _Solde du compte courant_", () => {
    const data = phone();
    const review = localWeekReview(data, SUNDAY);
    if (!review) throw new Error("no review");
    expect(balanceStep(review, data)).toEqual({
      accountId: X.accounts.compteCourant,
      title: "Solde du compte courant",
      balance: 139516,
    });
  });

  it("another default account wins over the engine's", () => {
    const data = phone(SUNDAY, (b) => {
      b.settings = { ...b.settings, defaultAccountId: X.accounts.livretA };
    });
    const review = localWeekReview(data, SUNDAY);
    if (!review) throw new Error("no review");
    expect(balanceStep(review, data)).toMatchObject({
      accountId: X.accounts.livretA,
      balance: 620000,
    });
  });

  it("no default account: the engine's pick, with the cache's balance", () => {
    const data = phone(SUNDAY, (b) => {
      b.settings = { ...b.settings, defaultAccountId: null };
    });
    const review = localWeekReview(data, SUNDAY);
    if (!review) throw new Error("no review");
    expect(balanceStep(review, data)).toMatchObject({
      accountId: review.balanceCheck?.accountId,
    });
  });
});

describe("withHeld (an assigned row stays while its undo lasts)", () => {
  const data = phone();
  const review = localWeekReview(data, SUNDAY);
  if (!review) throw new Error("no review");
  const [pharmacie, boulangerie] = review.unplanned;
  if (!pharmacie || !boulangerie) throw new Error("no rows");

  it("a row the engine no longer lists (it has a line now) keeps its place", () => {
    expect(withHeld([boulangerie], [pharmacie]).map((t) => t.id)).toEqual([
      pharmacie.id,
      boulangerie.id,
    ]);
  });

  it("listed by both (undone, or not yet assigned in the cache): once", () => {
    expect(
      withHeld([pharmacie, boulangerie], [pharmacie]).map((t) => t.id),
    ).toEqual([pharmacie.id, boulangerie.id]);
  });
});

describe("otherLineSections (Autre…: the expense's own month, like its chips)", () => {
  // Courses ends in November: a week across the month's start offers it for
  // a November expense only, whichever month the page's reminder names.
  const data = phone(SUNDAY, (b) => {
    b.lines = b.lines.map((l) =>
      l.id === X.lines.courses ? { ...l, endMonth: month("2026-11") } : l,
    );
  });
  const ids = (on: IsoDate, query = "") =>
    otherLineSections({ date: on }, data, SUNDAY, query).flatMap((s) =>
      s.rows.map((r) => r.line.id),
    );
  const lastOfNovember = budgetMonthRange(month("2026-11"), data.rules).end;
  const firstOfDecember = budgetMonthRange(DEC, data.rules).start;

  it("a November expense: November's lines", () => {
    expect(ids(lastOfNovember)).toContain(X.lines.courses);
  });

  it("a December expense: December's lines", () => {
    expect(ids(firstOfDecember)).not.toContain(X.lines.courses);
    expect(ids(firstOfDecember).length).toBeGreaterThan(0);
  });

  it("the search narrows them", () => {
    expect(ids(lastOfNovember, "cours")).toEqual([X.lines.courses]);
  });
});
