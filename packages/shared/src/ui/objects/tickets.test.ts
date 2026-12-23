// What is still to come, as tickets (pocket-objects.md § Ticket).
import { describe, expect, it } from "vitest";
import type { DueItem } from "../../api/months";
import type { Id, IsoDate, MonthKey } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { waitsToday } from "./slips";
import { type TicketsInput, ticketChoices, ticketsView } from "./tickets";

const d = (s: string) => s as IsoDate;
const L = X.lines;
const TODAY = d("2026-12-10");
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;

const item = (
  lineId: Id,
  dueDate: string,
  planned: number,
  over: Partial<DueItem> = {},
): DueItem => ({
  lineId,
  kind: "bill",
  month: "2026-12" as MonthKey,
  dueDate: d(dueDate),
  planned,
  actual: null,
  status: dueDate <= TODAY ? "due" : "upcoming",
  automatic: true,
  transactionId: null,
  ...over,
});
/** The example: one bill waits, four payments are to come. */
const due = [
  item(L.electricite, "2026-12-10", 6800, { automatic: false }),
  item(L.telephone, "2026-12-12", 1599),
  item(L.netflix, "2026-12-15", 1349),
  item(L.pretEtudiant, "2026-12-15", 9500),
  item(L.provision, "2026-12-28", 2917, { kind: "savings", automatic: false }),
];
const tickets = (over: Partial<TicketsInput> = {}) =>
  ticketsView({
    due,
    today: TODAY,
    monthEnd: d("2027-01-04"),
    lines: W.lines,
    groups: W.groups,
    accounts: W.accounts,
    defaultAccountId: X.accounts.compteCourant,
    ...over,
  });
const single = (it: DueItem) => {
  const day = tickets({ due: [it] }).days[0];
  const ticket = day?.tickets[0];
  if (!day || !ticket) throw new Error("no ticket");
  return { day, ticket };
};

describe("tickets", () => {
  it("by day, a day's payments joined, in the plan's order", () => {
    const view = tickets();
    expect(
      view.days.map((x) => [x.number, x.weekday, x.tickets.map((t) => t.name)]),
    ).toEqual([
      ["12", "sam.", ["Téléphone"]],
      ["15", "mar.", ["Netflix", "Prêt étudiant"]],
      ["28", "lun.", ["Provision assurance auto"]],
    ]);
    expect(view.count).toBe(4);
    expect(view.all).toBe("Tout afficher (4)");
    expect(view.nothing).toBeNull();
  });

  it("sorts what comes out of order", () => {
    const view = tickets({ due: [...due].reverse() });
    expect(view.days.map((x) => x.number)).toEqual(["12", "15", "28"]);
  });

  it("nothing is both a slip and a ticket, and nothing is lost", () => {
    const mixed = [
      ...due,
      item(L.loyer, "2026-12-05", 78000, { automatic: false }),
      // Due today and about to log itself: still to come.
      item(L.pretAuto, "2026-12-10", 21600),
      item(L.salaire, "2026-12-20", 100, { status: "settled" }),
      item(L.salaire, "2026-12-20", 0, { status: "skipped" }),
    ];
    const ids = tickets({ due: mixed }).days.flatMap((x) =>
      x.tickets.map((t) => t.lineId),
    );
    const waiting = mixed.filter(waitsToday).map((x) => x.lineId);
    expect(waiting).toEqual([L.electricite, L.loyer]);
    expect(ids.filter((x) => waiting.includes(x))).toEqual([]);
    expect(ids).toHaveLength(5);
    expect(ids[0]).toBe(L.pretAuto);
  });

  it("a ticket's words, look and action", () => {
    const { ticket } = single(item(L.netflix, "2026-12-15", 1349));
    expect({
      ...ticket,
      amount: plain(ticket.amount),
      spoken: plain(ticket.spoken),
    }).toMatchObject({
      lineId: L.netflix,
      month: "2026-12",
      name: "Netflix",
      icon: "subscriptions",
      color: "lilas",
      amount: "13,49 €",
      status: "automatique",
      statusIcon: "bolt",
      spoken: "Netflix, 13 euros 49, mardi 15, automatique",
    });
    const waits = single(
      item(L.provision, "2026-12-28", 2917, { automatic: false }),
    ).ticket;
    expect(waits).toMatchObject({
      status: "à valider",
      statusIcon: "schedule",
    });
  });

  it("a line's own icon, else its group's (D14.6)", () => {
    const lines = W.lines.map((l) =>
      l.id === L.netflix ? { ...l, icon: "movie" } : l,
    );
    const view = tickets({ lines });
    const all = view.days.flatMap((x) => x.tickets);
    expect(all.find((t) => t.lineId === L.netflix)?.icon).toBe("movie");
    // No icon of its own: its group's, looked up.
    const telephone = W.lines.find((l) => l.id === L.telephone);
    const group = W.groups.find((g) => g.id === telephone?.groupId);
    expect(telephone?.icon ?? null).toBeNull();
    expect(group?.icon).toBeTruthy();
    expect(all.find((t) => t.lineId === L.telephone)?.icon).toBe(group?.icon);
  });

  it("income has its plus", () => {
    const { ticket } = single(
      item(L.salaire, "2026-12-31", 240000, { kind: "income" }),
    );
    expect(plain(ticket.amount)).toBe("+2 400 €");
    expect(ticket.spoken).toContain("plus 2400 euros");
  });

  it("the next calendar month writes itself", () => {
    const { day, ticket } = single(item(L.netflix, "2027-01-02", 1349));
    expect(day).toMatchObject({ number: "2", weekday: "sam.", month: "janv." });
    expect(ticket.spoken).toContain("samedi 2 janvier");
    expect(single(item(L.netflix, "2027-01-01", 1349)).day.number).toBe("1er");
    expect(single(item(L.netflix, "2026-12-15", 1349)).day.month).toBeNull();
  });

  it("its sheet: day, amount, account, and what can be done", () => {
    const auto = single(item(L.netflix, "2026-12-15", 1349)).ticket.sheet;
    expect(auto).toEqual({
      title: "Netflix",
      day: "mardi 15 décembre",
      account: "Compte courant",
      choices: [
        { kind: "edit", label: "Modifier" },
        { kind: "skip", label: "Pas ce mois-ci" },
      ],
    });
    const waits = single(
      item(L.electricite, "2026-12-20", 6800, { automatic: false }),
    ).ticket.sheet;
    expect(waits.choices[0]).toEqual({ kind: "validate", label: "Valider" });
  });

  it("an automatic payment can change for its month first; one to confirm is typed as it is confirmed", () => {
    const automatic = single(item(L.netflix, "2026-12-15", 1349)).ticket;
    expect(ticketChoices(automatic)).toEqual([
      { kind: "thisMonth", label: "Changer pour ce mois seulement" },
      ...automatic.sheet.choices,
    ]);
    const waits = single(
      item(L.electricite, "2026-12-20", 6800, { automatic: false }),
    ).ticket;
    expect(ticketChoices(waits)).toEqual(waits.sheet.choices);
  });

  it("a line with no account is paid by the main one", () => {
    const lines = W.lines.map((l) =>
      l.id === L.netflix ? { ...l, defaultAccountId: null } : l,
    );
    const first = (defaultAccountId: Id | null) =>
      tickets({
        due: [item(L.netflix, "2026-12-15", 1)],
        lines,
        defaultAccountId,
      }).days[0]?.tickets[0]?.sheet.account;
    expect(first(X.accounts.compteCourant)).toBe("Compte courant");
    expect(first(null)).toBeNull();
  });

  it("nothing left to come", () => {
    const view = tickets({ due: due.slice(0, 1) });
    expect(view).toMatchObject({ days: [], count: 0 });
    expect(view.nothing).toBe("Plus rien à venir avant le 4 janvier");
  });
});
