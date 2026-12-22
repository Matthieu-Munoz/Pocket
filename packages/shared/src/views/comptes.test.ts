import { expect, it } from "vitest";
import { addDays, type Id, type IsoDate } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { accountPath } from "../engine/account-path";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { stateFromWorld } from "../fixtures/state-from-world";
import { comptesView, warningSlip } from "../ui/comptes/overview";
import { accountsBundle } from "./accounts";
import { comptesRead } from "./comptes";
import { comptesPaths } from "./comptes-paths";
import { homeBundle } from "./home";
import { homeObjects } from "./home-objects";
import { monthInputFor } from "./month-input";

const {
  compteCourant: main,
  livretA: bank,
  carteTitresRestaurant: card,
} = X.accounts;
const state = stateFromWorld(W);
const b = accountsBundle(state, { today: W.today });
const input = monthInputFor(state, b.current);
const paths = comptesPaths(input, b);

it.each([W, ownMonthWorld(), ownMonthWorld(15)])(
  "reconciles all daily points and signed detail rows with Home, including an independent account month",
  (world) => {
    const data = stateFromWorld(world);
    const home = homeBundle(data, { today: world.today });
    if (home.kind !== "month") throw Error("missing Home");
    const local = monthInputFor(data, home.current);
    const left = accountsLeft(
      local,
      home.accounts,
      home.defaultAccountId,
      home.summary,
    );
    const all = comptesPaths(
      local,
      accountsBundle(data, { today: world.today }),
    );
    expect([...all.keys()]).toEqual([...left.keys()]);
    for (const [id, figures] of left) {
      const path = all.get(id);
      expect(path).toEqual(
        accountPath({ input: local, today: world.today, left }, id),
      );
      expect(path?.points.at(-1)?.balance).toBe(figures.left);
      const { detail } = comptesRead(data, world.today, {
        kind: "account",
        id,
      });
      if (detail?.kind !== "account") throw Error("missing detail");
      expect(
        detail.upcoming?.rows.reduce((v, r) => v + r.amount, figures.balance) ??
          figures.balance,
      ).toBe(figures.left);
      if (path?.undated)
        expect(detail.upcoming?.rows.at(-1)).toMatchObject({
          amount: path.undated,
          day: null,
        });
    }
    const homePath = homeObjects(data, home, 50785).accounts?.path;
    const line = comptesRead(data, world.today).line;
    expect(line?.points.slice(line.todayIndex).map((p) => p.balance)).toEqual(
      homePath?.points.map((p) => p.balance),
    );
  },
);

it("keeps the forecast on today's second point on the account’s last day", () => {
  const today = "2027-01-04" as IsoDate;
  const { line, detail } = comptesRead(state, today, {
    kind: "account",
    id: main,
  });
  expect(line?.points.slice(-2)).toMatchObject([
    { day: today, real: true },
    { day: today, real: false },
  ]);
  expect(line?.readings.at(-1)?.title).toBe("Prévu au 4 janv.");
  expect(detail).toMatchObject({
    kind: "account",
    upcoming: { end: line?.end.balance },
  });
});

it("uses all three exact totals, includes loose money once and preserves the pending badge", () => {
  const view = comptesRead(state, W.today);
  expect(view.everyday.total?.amount).toBe(166585);
  expect(view.everyday.lead?.id).toBe(main);
  expect(view.everyday.others).toHaveLength(2);
  expect(view.savings.total.amount).toBe(620000);
  expect(view.savings.accounts[0]).toMatchObject({
    loose: 20332,
    allocate: true,
  });
  expect(view.savings.accounts[0]?.pots).toHaveLength(3);
  expect(view.debts?.total.amount).toBe(447500);
  expect(view.badge.count).toBe(b.pending.length);
  expect(view.line?.todayIndex).toBe(9);
  expect(view.line?.points.at(-1)?.balance).toBe(125360);
});
it("counts a split purchase by the unpaid remainder", () => {
  const withSplit = comptesRead(
    stateFromWorld({ ...W, baselineExcludes: [] }),
    W.today,
  );
  expect(withSplit.debts?.total.amount).toBe(507500);
  expect(withSplit.debts?.rows.at(-1)?.id).toBe(X.lines.ordinateur);
});
it("reads the voucher account's own month on the line and in the detail", () => {
  const other = ownMonthWorld();
  const data = stateFromWorld({
    ...other,
    settings: { ...other.settings, defaultAccountId: card },
  });
  const view = comptesRead(data, W.today, {
    kind: "account",
    id: card,
  });
  expect(view.everyday.lead?.id).toBe(card);
  expect(view.line?.end.day).toBe("2027-01-01");
  expect(view.detail).toMatchObject({
    kind: "account",
    upcoming: { end: view.line?.end.balance },
    visibility: null,
  });
});
it("keeps all seven pots and a savings main account out of the pocket, hides a lone everyday total and accounts for negatives", () => {
  const template = b.pots[0];
  if (!template) throw Error("no pot");
  const extra = Array.from({ length: 4 }, (_, i) => ({
    ...template,
    id: String(i) as Id,
    balance: 0,
    owedBack: 0,
  }));
  const household = {
    ...b,
    defaultAccountId: bank,
    accounts: b.accounts.filter((a) => a.id === main || a.id === bank),
    pots: [...b.pots, ...extra],
  };
  const one = comptesView(household, input, paths);
  expect(one.everyday.lead?.id).toBe(main);
  expect(one.everyday.total).toBeNull();
  expect(one.savings.accounts[0]?.pots).toHaveLength(7);
  expect(one.debts).toBeNull();
  const empty = comptesView(
    { ...household, accounts: household.accounts.filter((a) => a.id === bank) },
    input,
    new Map(),
  );
  expect(empty.everyday.lead).toBeNull();
  expect(empty.line).toBeNull();
  const negative = comptesView(
    {
      ...b,
      accounts: b.accounts.map((a) =>
        a.id === card ? { ...a, balance: -51 } : a,
      ),
    },
    input,
    paths,
  );
  expect(negative.everyday.total?.amount).toBe(148235 + 4000 - 51);
});
it("omits archived savings and handles a missing detail after a remote edit", () => {
  const data = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === bank ? { ...a, archivedAt: a.updatedAt } : a,
    ),
  });
  const view = comptesRead(data, W.today, {
    kind: "pot",
    id: X.pots.voyage,
  });
  expect(view.savings.accounts).toHaveLength(0);
  expect(view.archives).toBe(true);
  expect(view.detail).toEqual({
    kind: "gone",
    message: "Cette poche n’existe plus",
  });
});
it("warns before a second point today without counting it as a pending transfer", () => {
  const low = stateFromWorld({
    ...W,
    lines: W.lines.map((l) =>
      l.id === X.lines.electricite ? { ...l, amount: 148236 } : l,
    ),
  });
  const view = comptesRead(low, W.today);
  expect(view.line?.points.filter((p) => p.day === W.today)).toMatchObject([
    { balance: 148235, real: true },
    {
      balance: -1,
      real: false,
      items: [{ label: "Électricité", amount: -148236 }],
    },
  ]);
  expect(view.warnings[0]).toMatchObject({
    detail: "dès aujourd’hui",
    button: "Virer",
    day: W.today,
  });
  expect(view.badge.count).toBe(b.pending.length);
  const warning = view.warnings[0];
  if (!warning) throw Error("missing warning");
  expect(
    warningSlip(
      { ...warning, day: addDays(b.today, 1), source: null },
      b.today,
    ),
  ).toMatchObject({ detail: "à partir de demain", button: "Voir" });
  expect(
    warningSlip({ ...warning, day: addDays(b.today, 2) }, b.today).detail,
  ).toBe("à partir du 12 déc.");
  expect(
    warningSlip({ ...warning, alreadyBelow: true, overdraft: 3210 }, b.today)
      .detail,
  ).toBe("32,10 € de découvert");
});

it("previews real Home selection for the star, including a card with no row and both lists full", () => {
  const savings = b.accounts.find((a) => a.id === bank);
  const current = b.accounts.find((a) => a.id === main);
  if (!savings || !current) throw Error("missing accounts");
  const off = { ...savings, starred: false };
  const extras = Array.from({ length: 4 }, (_, i) => ({
    ...current,
    id: String(i) as Id,
    starred: true,
  }));
  const visibility = (n: number, mainId: Id | null = main) => {
    const result = comptesView(
      {
        ...b,
        defaultAccountId: mainId,
        accounts: [current, ...extras.slice(0, n), off],
      },
      input,
      paths,
      { kind: "account", id: bank },
    );
    if (result.detail?.kind !== "account") throw Error("no detail");
    return result.detail.visibility;
  };
  expect(visibility(2)).toMatchObject({
    label: "Visible à l’accueil",
    checked: false,
    message: "Ajouté à l’accueil",
    command: { type: "account.star", id: bank, body: { starred: true } },
    undo: { type: "account.star", id: bank, body: { starred: false } },
  });
  expect(visibility(4)).toMatchObject({
    message: "L’accueil est plein : retire un compte d’abord",
    command: { body: { starred: true } },
  });
  expect(visibility(4, bank)).toBeNull();
  const fallback = comptesView({ ...b, defaultAccountId: null }, input, paths, {
    kind: "account",
    id: main,
  });
  expect(fallback.detail).toMatchObject({ visibility: null });
});

it("provides Home’s row icons and pot levels without Home’s second figure or pot limit", () => {
  const home = homeBundle(state, { today: W.today });
  if (home.kind !== "month") throw Error("missing Home");
  const objects = homeObjects(state, home, 50785);
  const view = comptesRead(state, W.today);
  expect(view.line?.axis).toEqual({
    start: "1er déc.",
    today: "aujourd’hui",
    end: "4 janv.",
    planned: "1 253,60 €",
  });
  const rows = [view.everyday.lead, ...view.everyday.others];
  for (const row of objects.accounts?.rows ?? []) {
    expect(rows.find((r) => r?.id === row.id)).toMatchObject({
      name: row.name,
      icon: row.icon,
      today: row.today,
      planned: null,
      until: null,
    });
  }
  for (const tile of objects.pots?.pots ?? []) {
    const pot = view.savings.accounts
      .flatMap((a) => a.pots)
      .find((p) => p.id === tile.id);
    expect(pot?.tile).toMatchObject({
      color: tile.color,
      icon: tile.icon,
      level: tile.level,
      amount: tile.amount,
      goal: pot?.fact,
      spoken: pot?.spoken,
    });
    expect(pot?.tile).not.toHaveProperty("laterLevel");
  }
});

it("keeps an open overdue deposit on both accounts when only the payer rolls over", () => {
  const world = { ...W, accounts: W.accounts.map((a) => ({ ...a })) };
  const payer = world.accounts.find((a) => a.id === main);
  const receiver = world.accounts.find((a) => a.id === bank);
  const line = world.lines.find((l) => l.id === X.lines.provision);
  if (!payer || !receiver || !line) throw Error("missing account or line");
  payer.startingBalance = 120000;
  receiver.startingBalance = 300000;
  receiver.monthStart = [{ fromMonth: input.month, startDay: 15 }];
  world.lines = [{ ...line, amount: 10000, startMonth: input.month }];
  world.transactions = [];
  world.pendingTransfers = [];
  const state = stateFromWorld(world);
  for (const day of ["2027-01-04", "2027-01-05", "2027-01-14"]) {
    const today = day as IsoDate;
    const bundle = accountsBundle(state, { today });
    const paths = comptesPaths(monthInputFor(state, bundle.current), bundle);
    const home = homeBundle(state, { today });
    if (home.kind !== "month") throw Error("missing Home");
    const { slips } = homeObjects(state, home, home.summary.figures.forecast);
    expect(
      slips.due.filter(
        (d) =>
          d.lineId === line.id && d.month === input.month && d.status === "due",
      ),
    ).toHaveLength(1);
    // One December occurrence on each side through the 14th.
    expect(paths.get(bank)?.points.at(-1)).toMatchObject({
      day: "2027-01-14",
      balance: 310000,
    });
    // The payer also owes January once its cycle extends through February 4.
    expect(paths.get(main)?.points.at(-1)?.balance).toBe(
      day === "2027-01-04" ? 110000 : 100000,
    );
  }
});
