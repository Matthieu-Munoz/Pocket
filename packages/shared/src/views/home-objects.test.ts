// Home's objects from the local state, on the example world: every amount
// home.md gives for 10 December.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import {
  exampleNovembreTransactions,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { accountRowOpens, type SlipDevice, slipsView } from "../ui/objects";
import { homeBundle } from "./home";
import { homeObjects } from "./home-objects";
import { TestStore, txRow } from "./testing";

const TODAY = "2026-12-10" as IsoDate;
const A = X.accounts;
const L = X.lines;
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

const device: SlipDevice = {
  sync: null,
  tipsSeen: ["figure", "colour", "purchase"],
  mouse: false,
  later: [],
};
function read(
  s = new TestStore(W, TODAY),
  o: { today?: IsoDate; month?: string; forecast?: number; now?: string } = {},
) {
  const { today = TODAY, month, forecast = 50785, now } = o;
  const bundle = homeBundle(s.state, {
    today,
    month: month as MonthKey | undefined,
    now,
  });
  if (bundle.kind !== "month") throw new Error("setup");
  return homeObjects(s.state, bundle, forecast);
}

describe("10 December", () => {
  const home = read();

  it("two slips: the bill, then the transfer with its expense", () => {
    const { all } = slipsView({ ...home.slips, ...device });
    expect(all.map((s) => [plain(s.title), plain(s.detail)])).toEqual([
      ["Électricité", "68 € aujourd’hui"],
      ["Reprendre 180 €", "de la poche Voyage"],
    ]);
    expect(all[1]?.more?.text).toBe(
      "Pour Billets de train, payé avec la poche. Depuis le 1er décembre.",
    );
  });

  it("the lines in plan order, with their levels and months", () => {
    expect(
      home.lines.bars.map((b) => [b.name, b.level && +b.level.toFixed(3)]),
    ).toEqual([
      ["Courses", 0.371],
      ["Carburant", 0.375],
      ["Sorties", null],
      ["Coiffeur", 1],
      ["Animaux", 0.677],
      ["Cadeaux", 0.7],
    ]);
    expect(home.lines.bars[1]?.panel.history?.columns).toHaveLength(6);
    expect(home.lines.unplanned).toMatchObject({
      visible: true,
      end: "3 dépenses",
    });
    expect(
      home.lines.unplanned.rows.map((r) => [r.name, plain(r.amount)]),
    ).toEqual([
      ["Pharmacie", "7,40 €"],
      ["Quincaillerie", "21,10 €"],
      ["Cordonnerie", "14 €"],
    ]);
  });

  it("a line's own icon on its bar and its ticket, the group's otherwise (D14.6)", () => {
    const s = new TestStore(W, TODAY);
    const own = (id: string, icon: string) => {
      const line = s.all("line").find((l) => l.id === id);
      if (!line) throw Error(id);
      s.put("line", { ...line, icon });
    };
    const before = read(s);
    const bar = before.lines.bars[0];
    const ticket = before.tickets?.days[0]?.tickets[0];
    if (!bar || !ticket) throw Error("setup");
    own(bar.id, "movie");
    own(ticket.lineId, "flight");
    const after = read(s);
    expect(after.lines.bars[0]?.icon).toBe("movie");
    expect(after.lines.bars[1]?.icon).toBe(before.lines.bars[1]?.icon);
    expect(after.tickets?.days[0]?.tickets[0]?.icon).toBe("flight");
  });

  it("the tickets: what isn't a slip", () => {
    expect(
      home.tickets?.days.flatMap((d) => d.tickets.map((t) => t.name)),
    ).toEqual([
      "Téléphone",
      "Netflix",
      "Prêt étudiant",
      "Provision assurance auto",
    ]);
  });

  it("the accounts: rows, the main one's path, cards, and their sheets", () => {
    const { accounts } = home;
    expect(
      accounts?.rows.map((r) => [plain(r.today), plain(r.planned)]),
    ).toEqual([
      ["1 482,35 €", "1 253,60 €"],
      ["143,50 €", "52,80 €"],
      ["40,00 €", "40,00 €"],
    ]);
    expect(plain(accounts?.path.planned)).toBe("1 253,60 €");
    expect(accounts?.path.points.at(-1)?.balance).toBe(125360);
    expect(accounts?.cards.map((c) => c.id)).toEqual([
      A.carteTitresRestaurant,
      A.especes,
    ]);
    for (const { id } of [
      ...(accounts?.rows ?? []),
      ...(accounts?.cards ?? []),
    ]) {
      const sheet = accounts?.sheets[id];
      const amounts = sheet?.rows.map((r) => r.amount) ?? [];
      const end = amounts.pop();
      expect(amounts.reduce((a, b) => a + b, 0)).toBe(end);
    }
  });

  it("an account's row opens the ticket or the slip of the same payment", () => {
    const { all } = slipsView({ ...home.slips, ...device });
    const rows = home.accounts?.sheets[A.compteCourant]?.rows ?? [];
    const opens = (label: string) => {
      const row = rows.find((r) => r.label === label);
      if (!row) throw new Error(`no row ${label}`);
      return accountRowOpens(row.id, home.tickets, all);
    };
    expect(opens("Netflix")).toEqual({
      kind: "ticket",
      id: `${L.netflix}:2026-12`,
    });
    // Waits today: a slip, not a ticket.
    expect(opens("Électricité")).toEqual({
      kind: "slip",
      id: `due:${L.electricite}:2026-12`,
    });
    expect(opens("À reprendre de la poche Voyage")?.kind).toBe("slip");
    expect(opens("Aujourd’hui")).toBeNull();
    expect(opens("Dépenses encore prévues")).toBeNull();
    // The same saving, on the account it arrives on.
    expect(
      accountRowOpens(`${L.provision}:2026-12:in`, home.tickets, all),
    ).toEqual({ kind: "ticket", id: `${L.provision}:2026-12` });
  });

  it("the pots, in Comptes' order, with the color of the group that fills them", () => {
    expect(
      home.pots?.pots.map((p) => [
        p.name,
        plain(p.amount),
        plain(p.goal),
        p.color,
      ]),
    ).toEqual([
      ["Voyage", "1 800 €", "sur 3 000 €", "mimosa"],
      ["Épargne générale", "4 080 €", "sans objectif", "mimosa"],
      ["Provision assurance auto", "116,68 €", "sur 350 €", "mimosa"],
    ]);
  });

  it("a purchase is tested on the figure given and À venir's margins", () => {
    expect(home.purchase).toEqual({
      month: "2026-12",
      forecast: 50785,
      coming: [
        expect.objectContaining({ month: "2027-01", margin: 58235 }),
        expect.objectContaining({ month: "2027-02", margin: 59735 }),
      ],
    });
  });

  it("the figure is the caller's: below zero, the month is short", () => {
    const { slips } = read(undefined, { forecast: -5215 });
    expect(slipsView({ ...slips, ...device }).front?.key).toBe("short");
  });
});

describe("4 January, a Monday and décembre's last day", () => {
  it("Courses says its week, then all the month leaves", () => {
    const today = "2027-01-04" as IsoDate;
    const { bars } = read(new TestStore(W, today), { today }).lines;
    const courses = bars.find((b) => b.id === L.courses);
    const said = (parts: { text: string }[] | null | undefined) =>
      plain(parts?.map((p) => p.text).join(""));
    expect(plain(courses?.spoken)).toBe(
      "Courses, reste 35 euros cette semaine",
    );
    expect(said(courses?.panel.sentence)).toBe(
      "Il reste 35 € jusqu’à dimanche",
    );
    expect(said(courses?.panel.second)).toBe("et 90,70 € jusqu’au 4 janvier");
  });
});

describe("the check-in and the close", () => {
  it("Sunday evening: what is to sort in the week", () => {
    const { slips } = read(undefined, {
      today: "2026-12-13" as IsoDate,
      now: "2026-12-13T19:00:00.000Z",
    });
    // Pharmacie, on the 9th; the two others were the week before.
    expect(slips.checkIn).toMatchObject({ week: "2026-12-07", unplanned: 1 });
  });

  it("décembre over: to close, and its expenses counted no more", () => {
    const { slips } = read(undefined, { today: "2027-01-06" as IsoDate });
    expect(slips.monthToClose).toBe("2026-12");
  });
});

describe("another month", () => {
  it("ahead: the lines planned, nothing else, the purchase still on today", () => {
    const home = read(undefined, { month: "2027-01" });
    expect(home).toMatchObject({ tickets: null, accounts: null, pots: null });
    expect(home.lines.bars.every((b) => b.planned)).toBe(true);
    expect(home.lines.unplanned.visible).toBe(false);
    expect(home.purchase.month).toBe("2026-12");
    expect(slipsView({ ...home.slips, ...device }).all).toEqual([]);
  });

  it("closed: final levels, hors plan's total, no slip", () => {
    const s = new TestStore(
      {
        ...W,
        transactions: [...W.transactions, ...exampleNovembreTransactions],
      },
      TODAY,
    );
    const home = read(s, { month: "2026-11" });
    expect(home.tickets).toBeNull();
    expect(home.lines.unplanned).toMatchObject({ visible: true, end: null });
    expect(home.lines.bars[0]?.panel.history).toBeNull();
    expect(slipsView({ ...home.slips, ...device }).all).toEqual([]);
  });

  it("closed: each line as its close froze it, whatever changed since", () => {
    // The seed has the close, not November's expenses.
    const courses = read(undefined, { month: "2026-11" }).lines.bars[0];
    expect(courses?.panel.sentence.map((p) => plain(p.text)).join("")).toBe(
      "Il restait 8,70 € sur 150 €",
    );
    expect(courses?.level).toBeCloseTo(870 / 15000);
  });
});

describe("what is left out", () => {
  it("no pot: no pots; an archived one neither", () => {
    const archived = {
      ...W,
      pots: W.pots.map((p) => ({ ...p, archivedAt: "2026-12-01T00:00:00Z" })),
    };
    expect(read(new TestStore(archived, TODAY)).pots).toBeNull();
  });

  it("a deleted expense, and one a pot pays, aren't in hors plan", () => {
    const s = new TestStore(W, TODAY);
    s.put(
      "transaction",
      txRow({
        id: "0193a5b2-7c00-7000-8000-0000000e0001" as Id,
        accountId: A.compteCourant,
        name: "Fleurs",
        amount: 900,
        type: "refund",
        date: TODAY,
      }),
    );
    s.ok({ type: "transaction.delete", id: X.transactions.pharmacie });
    const { unplanned } = read(s).lines;
    expect(unplanned.rows.map((r) => r.name)).toEqual([
      "Fleurs",
      "Quincaillerie",
      "Cordonnerie",
    ]);
    expect(plain(unplanned.rows[0]?.amount)).toBe("+9 €");
    expect(plain(unplanned.sentence[0]?.text)).toBe("26,10 €");
  });

  it("a card with its own month ends on its own day", () => {
    const home = read(new TestStore(ownMonthWorld(8), TODAY));
    const row = home.accounts?.rows.find(
      (r) => r.id === A.carteTitresRestaurant,
    );
    expect(row?.until).toBe("au 7 janv.");
    const bar = home.lines.bars.find((b) => b.id === L.courses);
    expect(bar?.panel.second?.map((p) => p.text).join("")).toContain(
      "7 janvier",
    );
  });
});
