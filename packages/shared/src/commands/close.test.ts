// Ported from the service's close.test.ts (with close.fixture.ts): the month
// close and its reopen on the example world with novembre's rows, plus what
// a close as one command adds: every record at once with natural-key ids,
// `lateChangesIn` frozen, and two devices' identical closes merging to one.
import { describe, expect, it } from "vitest";
import { closeResponseSchema } from "../api/close";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { leftoverSplitOf } from "../engine/close";
import { novembreTransactions } from "../engine/close.testkit";
import { dueItems } from "../engine/month";
import { potAvailable } from "../engine/pots";
import {
  exampleNovembreElectricite,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import type { Cents } from "../format/money";
import { idFor } from "../local/ids";
import { closeFirstText, reopenFirstText } from "../ui/close";
import { closePreviewOf } from "../views/close";
import { monthInputFor } from "../views/month-input";
import {
  balanceInputs,
  balanceOfPot,
  pendingTransfersOf,
  transactionsOf,
} from "../views/rows";
import { TestStore, txRow } from "../views/testing";
import type { RecordWrite } from "./types";

const NOV = "2026-11" as MonthKey;
const OCT = "2026-10" as MonthKey;
const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;
const A = X.accounts;
const L = X.lines;
const P = X.pots;
const stored = W.closes.find((c) => c.month === NOV)?.snapshot;
if (!stored) throw new Error("no novembre");

/** The world with novembre's rows (close.fixture.ts): closed, or as on 5 December before its close. */
function worldWithNovembre(state: "closed" | "beforeClose"): TestStore {
  const closed = state === "closed";
  const dropTx = new Set<string>(
    closed
      ? []
      : [
          X.transactions.horsPlanApresCloture,
          X.transactions.virementResteNovembre,
        ],
  );
  const world = {
    ...W,
    transactions: [
      ...W.transactions.filter((t) => !dropTx.has(t.id)),
      ...novembreTransactions({ electricite: closed }),
    ],
    pendingTransfers: closed
      ? W.pendingTransfers
      : W.pendingTransfers.filter(
          (p) => p.id !== X.pendingTransfers.resteNovembre,
        ),
    carried: closed ? W.carried : W.carried.filter((c) => c.fromMonth !== NOV),
    closes: closed ? W.closes : W.closes.filter((c) => c.month !== NOV),
  };
  return new TestStore(world, today);
}

/** Électricité validated at 71,20 € on 10 November, as in the example. */
function validateElectricite(s: TestStore) {
  const row = novembreTransactions().find(
    (t) => t.id === exampleNovembreElectricite,
  ) as Transaction;
  s.put("transaction", { ...row, tags: [] });
}

let n = 0;
/** A hors plan expense counting for novembre. */
function horsPlan(s: TestStore, amount: number) {
  s.put(
    "transaction",
    txRow({
      id: `0193a5b2-7c00-7000-8000-0000000c${(n++).toString(16).padStart(4, "0")}` as Id,
      accountId: A.compteCourant,
      amount: amount as Cents,
      date: "2026-11-25" as IsoDate,
    }),
  );
}

const close = (s: TestStore, month: MonthKey, leftoverChoice: unknown) =>
  s.run({ type: "month.close", month, body: { leftoverChoice } as never });
const closeOk = (s: TestStore, month: MonthKey, leftoverChoice: unknown) =>
  s.ok({ type: "month.close", month, body: { leftoverChoice } as never });
const reopen = (s: TestStore, month: MonthKey) =>
  s.run({ type: "month.reopen", month });
const closeRows = (s: TestStore, month: MonthKey) =>
  s.all("monthClose").filter((c) => c.month === month);
const carriedFrom = (s: TestStore, month: MonthKey) =>
  s.all("carriedEntry").filter((c) => c.fromMonth === month);
const leftoverTransfers = (s: TestStore, month: MonthKey) =>
  pendingTransfersOf(s.state).filter(
    (p) =>
      p.sourceMonth === month &&
      (p.kind === "leftoverToPot" || p.kind === "coverFromPot"),
  );
const overrideOf = (s: TestStore, lineId: Id, month: MonthKey) =>
  s.all("lineOverride").find((o) => o.lineId === lineId && o.month === month);
const voyageAvailable = (s: TestStore) => {
  const pot = s.get("pot", P.voyage);
  if (!pot) throw new Error("no Voyage");
  return potAvailable({ ...pot, ...balanceOfPot(pot, balanceInputs(s.state)) });
};
const preview = (s: TestStore, month: MonthKey, at: IsoDate = today) => {
  const p = closePreviewOf(s.state, month, at);
  if ("error" in p) throw new Error(p.message);
  return p;
};

describe("closing the month as reviewed before sync", () => {
  const changed = {
    error: "conflict",
    message: CONFLICT_MESSAGES.changedClose,
  };
  const submit = (s: TestStore, expected: ReturnType<typeof preview>) =>
    s.run({
      type: "month.close",
      month: NOV,
      body: { leftoverChoice: { kind: "pot", potId: P.voyage } },
      expected,
    });

  it("does not silently skip a newly due bill, even when the leftover is unchanged", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const reviewed = preview(s, NOV);
    expect(reviewed.unresolved).toEqual([]);
    // Sync removes the payment and brings in an equal expense.
    s.apply([
      { kind: "transaction", id: exampleNovembreElectricite, data: null },
    ]);
    horsPlan(s, 7120);
    const fresh = preview(s, NOV);
    expect(fresh.leftover).toBe(reviewed.leftover);
    expect(fresh.unresolved.map((d) => d.lineId)).toEqual([L.electricite]);
    expect(submit(s, reviewed)).toEqual(changed);
    expect(closeRows(s, NOV)).toEqual([]);
    expect(carriedFrom(s, NOV)).toEqual([]);
    expect(leftoverTransfers(s, NOV)).toEqual([]);
    expect(overrideOf(s, L.electricite, NOV)).toBeUndefined();
    // An intentional close with the refreshed unresolved bill still skips it.
    expect(submit(s, fresh)).toMatchObject({
      result: { close: { effects: { skippedLineIds: [L.electricite] } } },
    });
  });

  it("requires another review before sending a different leftover", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const reviewed = preview(s, NOV);
    horsPlan(s, 1200);
    expect(submit(s, reviewed)).toEqual(changed);
    expect(leftoverTransfers(s, NOV)).toEqual([]);
    expect(submit(s, preview(s, NOV))).toMatchObject({
      result: { pendingTransfer: { amount: 11440 } },
    });
  });

  it("refuses amounts that moved without moving the leftover", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const reviewed = preview(s, NOV);
    // As much more on Courses as less out of the plan.
    const courses = reviewed.lines.find((l) => l.lineId === L.courses);
    if (!courses) throw new Error("no courses");
    const moved = {
      ...reviewed,
      unplanned: reviewed.unplanned + 500,
      spending: reviewed.spending - 500,
      lines: reviewed.lines.map((l) =>
        l === courses ? { ...l, actual: l.actual - 500 } : l,
      ),
    };
    expect(submit(s, moved)).toEqual(changed);
    expect(submit(s, reviewed)).toHaveProperty("result");
  });

  it("checks what was already sent even at the same leftover", () => {
    const s = worldWithNovembre("closed");
    s.ok({ type: "month.reopen", month: NOV });
    const fresh = preview(s, NOV);
    expect(fresh.alreadySent?.amount).toBe(12640);
    expect(submit(s, { ...fresh, alreadySent: null })).toEqual(changed);
    expect(submit(s, fresh)).toMatchObject({
      result: { pendingTransfer: { kind: "coverFromPot", amount: 1200 } },
    });
  });
});

describe("novembre before its close", () => {
  it("the preview gives the month-close example once Électricité is validated, closeFirst null", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const p = preview(s, NOV);
    expect(p).toMatchObject({
      ...stored,
      lines: expect.any(Array),
      unresolved: [],
      closeFirst: null,
      alreadySent: null,
      lateChange: 0,
    });
    expect(p.lines).toEqual(stored.lines);
  });

  it("the preview lists Électricité still to validate, counted as skipped", () => {
    const s = worldWithNovembre("beforeClose");
    const p = preview(s, NOV);
    expect(p.unresolved.map((d) => d.lineId)).toEqual([L.electricite]);
    expect(p.leftover).toBe(12640 + 7120);
  });

  it("octobre reopened too: novembre's closeFirst is octobre and the close is a 409", () => {
    const s = worldWithNovembre("beforeClose");
    const oct = closeRows(s, OCT)[0];
    if (!oct) throw new Error("no octobre");
    s.put("monthClose", { ...oct, reopenedAt: "2026-12-06T09:00:00.000Z" });
    expect(preview(s, NOV).closeFirst).toBe(OCT);
    expect(close(s, NOV, { kind: "carry" })).toEqual({
      error: "conflict",
      message: closeFirstText(OCT),
    });
    expect(closeFirstText(OCT)).toBe("Clôture d’abord octobre.");
    expect(closeRows(s, NOV)).toHaveLength(0);
  });

  it("décembre isn't over: 409 _Décembre se termine le 4 janvier._, preview and close", () => {
    const s = worldWithNovembre("beforeClose");
    const refusal = {
      error: "conflict",
      message: "Décembre se termine le 4 janvier.",
    };
    expect(closePreviewOf(s.state, DEC, today)).toEqual(refusal);
    expect(close(s, DEC, { kind: "carry" })).toEqual(refusal);
  });

  it("a month before the first one is a 404", () => {
    const s = worldWithNovembre("beforeClose");
    expect(closePreviewOf(s.state, "2026-06" as MonthKey, today)).toMatchObject(
      {
        error: "not_found",
      },
    );
  });

  it("to Voyage: one close, Cadeaux's rollover into décembre, one leftoverToPot of 126,40 € from Compte courant", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    expect(closeResponseSchema.parse(response)).toEqual(response);
    expect(response.close).toMatchObject({
      id: idFor("monthClose", [NOV]),
      month: NOV,
      reopenedAt: null,
      leftoverChoice: { kind: "pot", potId: P.voyage },
      snapshot: stored,
      effects: {
        skippedLineIds: [],
        archivedLineIds: [],
        archivedAccountIds: [],
      },
    });
    expect(response.carried).toEqual([
      expect.objectContaining({
        id: idFor("carriedEntry", [NOV, L.cadeaux]),
        intoMonth: DEC,
        fromMonth: NOV,
        reason: "rollover",
        amount: 3000,
        lineId: L.cadeaux,
      }),
    ]);
    expect(response.pendingTransfer).toMatchObject({
      kind: "leftoverToPot",
      fromAccountId: A.compteCourant,
      fromPotId: null,
      toAccountId: A.livretA,
      toPotId: P.voyage,
      amount: 12640,
      sourceMonth: NOV,
      doneAt: null,
      deletedAt: null,
    });
    expect(closeRows(s, NOV)).toHaveLength(1);
    expect(carriedFrom(s, NOV)).toHaveLength(1);
    expect(leftoverTransfers(s, NOV)).toHaveLength(1);
    // A second close (a retry) answers the stored close and writes nothing.
    expect(close(s, NOV, { kind: "carry" })).toEqual({
      writes: [],
      result: response,
      notes: [],
    });
  });

  it("Électricité left unresolved: skipped for real (an override 0), kept on the close", () => {
    const s = worldWithNovembre("beforeClose");
    const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    expect(overrideOf(s, L.electricite, NOV)).toMatchObject({ amount: 0 });
    expect(response.close.effects.skippedLineIds).toEqual([L.electricite]);
    expect(response.close.snapshot.leftover).toBe(19760);
    expect(response.pendingTransfer?.amount).toBe(19760);
    // The stored snapshot is the recompute: no late change.
    expect(preview(s, NOV).lateChange).toBe(0);
  });

  it("kept for décembre: a leftover entry, no transfer", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const response = closeOk(s, NOV, { kind: "carry" });
    expect(response.pendingTransfer).toBeNull();
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", 12640],
    ]);
    expect(response.carried[1]?.id).toBe(
      idFor("carriedEntry", [NOV, "leftover"]),
    );
    expect(leftoverTransfers(s, NOV)).toHaveLength(0);
  });

  it("a negative leftover kept: a negative leftover entry", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 20000);
    const response = closeOk(s, NOV, { kind: "carry" });
    expect(response.close.snapshot.leftover).toBe(-7360);
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", -7360],
    ]);
  });

  it("a negative leftover covered from Voyage: a coverFromPot to Compte courant", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 20000);
    const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    expect(response.pendingTransfer).toMatchObject({
      kind: "coverFromPot",
      fromAccountId: A.livretA,
      fromPotId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      amount: 7360,
      sourceMonth: NOV,
    });
    expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
  });

  it("a pot holding less than the deficit covers what it has; the rest is kept for décembre", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 500000);
    const available = voyageAvailable(s);
    const deficit = 500000 - 12640;
    expect(available).toBeGreaterThan(0);
    expect(available).toBeLessThan(deficit);
    const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    expect(response.pendingTransfer).toMatchObject({
      kind: "coverFromPot",
      amount: available,
    });
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", available - deficit],
    ]);
  });

  it("an empty pot can't cover: 400, nothing written", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 500000);
    const first = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    const cover = first.pendingTransfer;
    if (!cover) throw new Error("no cover");
    // Voyage's cover done (as markTransferDone writes it): the pot is empty.
    const doneTx = "0193a5b2-7c00-7000-8000-0000000d0001" as Id;
    s.put(
      "transaction",
      txRow({
        id: doneTx,
        type: "transfer",
        amount: cover.amount,
        date: "2026-12-09" as IsoDate,
        accountId: A.livretA,
        potId: P.voyage,
        toAccountId: A.compteCourant,
      }),
    );
    s.put("pendingTransfer", {
      ...cover,
      doneAt: s.ctx.now,
      transferTransactionId: doneTx,
    });
    expect(voyageAvailable(s)).toBe(0);
    s.ok({ type: "month.reopen", month: NOV });
    const before = leftoverTransfers(s, NOV);
    expect(close(s, NOV, { kind: "pot", potId: P.voyage })).toMatchObject({
      error: "invalid",
    });
    expect(leftoverTransfers(s, NOV)).toEqual(before);
    expect(closeRows(s, NOV)[0]?.reopenedAt).not.toBeNull();
  });

  it("a zero leftover: no choice, nothing sent or kept", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 12640);
    const response = closeOk(s, NOV, null);
    expect(response.close.leftoverChoice).toBeNull();
    expect(response.pendingTransfer).toBeNull();
    expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
  });

  it("no choice for a leftover that isn't 0: 400", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    expect(close(s, NOV, null)).toMatchObject({ error: "invalid" });
    expect(closeRows(s, NOV)).toHaveLength(0);
  });

  it("a paid-off loan and a finished instalment are archived, and a reopen brings them back", () => {
    const s = worldWithNovembre("beforeClose");
    const pret = s.get("account", A.pretEtudiant);
    if (!pret) throw new Error("no Prêt étudiant");
    s.put("account", {
      ...pret,
      startingBalance: 9500,
      startingDate: "2026-11-01",
    });
    const ordinateur = W.lines.find((l) => l.id === L.ordinateur);
    if (!ordinateur) throw new Error("no Ordinateur");
    s.put("line", {
      ...ordinateur,
      startMonth: "2026-08",
      endMonth: NOV,
      // Not logged by itself: novembre's payment stays to validate.
      automatic: false,
    });
    validateElectricite(s);
    const response = closeOk(s, NOV, { kind: "carry" });
    expect(response.close.effects).toEqual({
      skippedLineIds: [L.ordinateur],
      replacedOverrides: [],
      archivedLineIds: [L.ordinateur, L.pretEtudiant].sort(),
      archivedAccountIds: [A.pretEtudiant],
    });
    const archived = () => ({
      lines: s
        .all("line")
        .filter((l) => l.archivedAt !== null)
        .map((l) => l.id)
        .sort(),
      accounts: s
        .all("account")
        .filter((a) => a.archivedAt !== null)
        .map((a) => a.id),
    });
    expect(archived()).toEqual({
      lines: [L.ordinateur, L.pretEtudiant].sort(),
      accounts: [A.pretEtudiant],
    });
    // One brought back by hand since: the reopen doesn't write it again (R3).
    s.ok({ type: "line.unarchive", id: L.ordinateur });
    s.ok({ type: "account.unarchive", id: A.pretEtudiant });
    const reopened = reopen(s, NOV);
    if (!("writes" in reopened)) throw new Error("not reopened");
    expect(
      reopened.writes
        .filter((w) => w.kind === "line" || w.kind === "account")
        .map((w) => w.id),
    ).toEqual([L.pretEtudiant]);
    expect(archived()).toEqual({ lines: [], accounts: [] });
    expect(overrideOf(s, L.ordinateur, NOV)).toBeUndefined();
  });
});

describe("sharing the leftover (D14)", () => {
  const split = (s: TestStore) =>
    leftoverSplitOf(
      closeRows(s, NOV)[0] as never,
      pendingTransfersOf(s.state),
      s.all("carriedEntry"),
    );

  it("80 € of 126,40 € to Voyage: a transfer of 80 €, 46,40 € kept for décembre, both stored", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const response = closeOk(s, NOV, {
      kind: "pot",
      potId: P.voyage,
      amount: 8000,
    });
    expect(response.pendingTransfer).toMatchObject({
      kind: "leftoverToPot",
      amount: 8000,
    });
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", 4640],
    ]);
    expect(response.close.leftoverChoice).toEqual({
      kind: "pot",
      potId: P.voyage,
      amount: 8000,
    });
    expect(response.close.leftoverSplit).toEqual({
      pot: 8000,
      nextMonth: 4640,
    });
    expect(split(s)).toEqual({ pot: 8000, nextMonth: 4640 });
  });

  it("the amount equal to the remainder is the same as no amount", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const response = closeOk(s, NOV, {
      kind: "pot",
      potId: P.voyage,
      amount: 12640,
    });
    expect(response.pendingTransfer?.amount).toBe(12640);
    expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
    expect(response.close.leftoverSplit).toEqual({ pot: 12640, nextMonth: 0 });
  });

  it("no amount: the whole remainder to the pot; kept: all of it to décembre", () => {
    const a = worldWithNovembre("beforeClose");
    validateElectricite(a);
    expect(
      closeOk(a, NOV, { kind: "pot", potId: P.voyage }).close.leftoverSplit,
    ).toEqual({ pot: 12640, nextMonth: 0 });
    const b = worldWithNovembre("beforeClose");
    validateElectricite(b);
    expect(closeOk(b, NOV, { kind: "carry" }).close.leftoverSplit).toEqual({
      pot: 0,
      nextMonth: 12640,
    });
  });

  it("a month that went over: −50 € from Voyage, −23,60 € off décembre", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 20000);
    const response = closeOk(s, NOV, {
      kind: "pot",
      potId: P.voyage,
      amount: -5000,
    });
    expect(response.pendingTransfer).toMatchObject({
      kind: "coverFromPot",
      amount: 5000,
    });
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", -2360],
    ]);
    expect(response.close.leftoverSplit).toEqual({
      pot: -5000,
      nextMonth: -2360,
    });
  });

  it("a pot holding less than the deficit: its split says what it gave", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    horsPlan(s, 500000);
    const available = voyageAvailable(s);
    const deficit = 500000 - 12640;
    const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    expect(response.close.leftoverSplit).toEqual({
      pot: -available,
      nextMonth: available - deficit,
    });
  });

  it("refuses a share of the wrong sign, of 0, larger than the leftover, or more than the pot has", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    for (const amount of [-1000, 0, 12641]) {
      expect(
        close(s, NOV, { kind: "pot", potId: P.voyage, amount }),
      ).toMatchObject({ error: "invalid" });
    }
    horsPlan(s, 500000);
    const available = voyageAvailable(s);
    expect(
      close(s, NOV, {
        kind: "pot",
        potId: P.voyage,
        amount: -(available + 100),
      }),
    ).toMatchObject({ error: "invalid" });
    expect(closeRows(s, NOV)).toHaveLength(0);
  });

  it("reopened then closed again with another share: the new split, one leftover carry", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    closeOk(s, NOV, { kind: "pot", potId: P.voyage, amount: 8000 });
    s.ok({ type: "month.reopen", month: NOV });
    const again = closeOk(s, NOV, {
      kind: "pot",
      potId: P.voyage,
      amount: 2000,
    });
    expect(again.close.leftoverSplit).toEqual({ pot: 2000, nextMonth: 10640 });
    expect(
      leftoverTransfers(s, NOV)
        .filter((t) => t.deletedAt === null)
        .map((t) => t.amount),
    ).toEqual([2000]);
    expect(
      carriedFrom(s, NOV).filter((c) => c.reason === "leftover"),
    ).toMatchObject([{ amount: 10640 }]);
    expect(split(s)).toEqual({ pot: 2000, nextMonth: 10640 });
  });

  it("a close from before D14 (no split stored) derives it from its transfer and carry", () => {
    const s = worldWithNovembre("beforeClose");
    validateElectricite(s);
    const response = closeOk(s, NOV, {
      kind: "pot",
      potId: P.voyage,
      amount: 8000,
    });
    const old = {
      ...response.close,
      leftoverChoice: { kind: "pot" as const, potId: P.voyage },
      leftoverSplit: null,
    };
    expect(
      leftoverSplitOf(old, pendingTransfersOf(s.state), s.all("carriedEntry")),
    ).toEqual({ pot: 8000, nextMonth: 4640 });
    // No records at all: read from the choice.
    expect(leftoverSplitOf(old, [], [])).toEqual({
      pot: old.snapshot.leftover,
      nextMonth: 0,
    });
    expect(
      leftoverSplitOf({ ...old, leftoverChoice: { kind: "carry" } }, [], []),
    ).toEqual({ pot: 0, nextMonth: old.snapshot.leftover });
    expect(leftoverSplitOf({ ...old, leftoverChoice: null }, [], [])).toEqual({
      pot: 0,
      nextMonth: 0,
    });
  });
});

describe("reopen", () => {
  it("an undone transfer is soft-deleted, the carries and the skip undone", () => {
    const s = worldWithNovembre("beforeClose");
    closeOk(s, NOV, { kind: "pot", potId: P.voyage });
    const { close: reopened } = s.ok({ type: "month.reopen", month: NOV });
    expect(reopened.month).toBe(NOV);
    expect(reopened.reopenedAt).toBe(s.ctx.now);
    expect(reopened.lateChangesIn).toEqual({});
    expect(carriedFrom(s, NOV)).toEqual([]);
    const [transfer] = leftoverTransfers(s, NOV);
    expect(transfer?.deletedAt).not.toBeNull();
    expect(overrideOf(s, L.electricite, NOV)).toBeUndefined();
    // A retry answers the reopened close.
    expect(reopen(s, NOV)).toEqual({
      writes: [],
      result: { close: reopened },
      notes: [],
    });
  });

  it("Électricité's own 80 € for novembre, left unresolved: the close skips it, the reopen gives the 80 € back", () => {
    const s = worldWithNovembre("beforeClose");
    s.ok({
      type: "lineOverride.put",
      lineId: L.electricite,
      month: NOV,
      body: { amount: 8000 },
    });
    const response = closeOk(s, NOV, { kind: "carry" });
    expect(response.close.effects.skippedLineIds).toEqual([L.electricite]);
    expect(response.close.effects.replacedOverrides).toEqual([
      { lineId: L.electricite, amount: 8000 },
    ]);
    expect(overrideOf(s, L.electricite, NOV)).toMatchObject({ amount: 0 });
    s.ok({ type: "month.reopen", month: NOV });
    expect(overrideOf(s, L.electricite, NOV)).toMatchObject({ amount: 8000 });
  });

  describe("novembre closed, its leftover moved to Voyage on 7 December", () => {
    it("reopen: the done transfer kept, the rollover and the late change gone", () => {
      const s = worldWithNovembre("closed");
      s.ok({ type: "month.reopen", month: NOV });
      expect(carriedFrom(s, NOV)).toEqual([]);
      const transfers = leftoverTransfers(s, NOV);
      expect(transfers).toHaveLength(1);
      expect(transfers[0]).toMatchObject({
        id: X.pendingTransfers.resteNovembre,
        deletedAt: null,
      });
    });

    it("octobre can't be reopened while novembre is closed: 409 _Rouvre d’abord novembre._", () => {
      const s = worldWithNovembre("closed");
      expect(reopen(s, OCT)).toEqual({
        error: "conflict",
        message: reopenFirstText(NOV),
      });
      expect(reopenFirstText(NOV)).toBe("Rouvre d’abord novembre.");
    });

    it("a month never closed: 404", () => {
      const s = worldWithNovembre("closed");
      expect(reopen(s, DEC)).toMatchObject({ error: "not_found" });
    });

    it("closed again: 126,40 € already sent, only the difference makes a transfer", () => {
      const s = worldWithNovembre("closed");
      s.ok({ type: "month.reopen", month: NOV });
      const p = preview(s, NOV);
      expect(p.alreadySent).toEqual({ potId: P.voyage, amount: 12640 });
      // The 12 € added after the first close now counts in the leftover.
      expect(p.leftover).toBe(12640 - 1200);
      expect(p.lateChange).toBe(0);
      const response = closeOk(s, NOV, { kind: "pot", potId: P.voyage });
      expect(response.pendingTransfer).toMatchObject({
        kind: "coverFromPot",
        fromPotId: P.voyage,
        amount: 1200,
      });
      expect(leftoverTransfers(s, NOV).map((t) => [t.kind, t.amount])).toEqual([
        ["leftoverToPot", 12640],
        ["coverFromPot", 1200],
      ]);
    });

    it("closed again with the same leftover: nothing to choose, nothing written", () => {
      const s = worldWithNovembre("closed");
      // The 12 € gone: the leftover is the 126,40 € already sent.
      s.apply([
        {
          kind: "transaction",
          id: X.transactions.horsPlanApresCloture,
          data: null,
        },
      ]);
      s.ok({ type: "month.reopen", month: NOV });
      const response = closeOk(s, NOV, null);
      expect(response.close.leftoverChoice).toBeNull();
      expect(response.pendingTransfer).toBeNull();
      expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
    });

    it("past the purge, a deleted automatic Loyer is never logged again in the reopened month: it is due", () => {
      const s = worldWithNovembre("closed");
      s.ok({ type: "month.reopen", month: NOV });
      // Novembre's Loyer purged: no record left on the line.
      for (const t of transactionsOf(s.state)) {
        if (t.lineId === L.loyer && t.occurrenceMonth === NOV)
          s.records.delete(`transaction:${t.id}`);
      }
      const loyer = dueItems(monthInputFor(s.state, NOV), today).find(
        (d) => d.lineId === L.loyer,
      );
      expect(loyer?.status).toBe("due");
      expect(preview(s, NOV).unresolved.map((d) => d.lineId)).toContain(
        L.loyer,
      );
    });
  });
});

describe("the close as one command (design §7.5)", () => {
  it("writes every record of the close at once: skip, rollover, leftover transfer, close", () => {
    const s = worldWithNovembre("beforeClose");
    const outcome = close(s, NOV, { kind: "pot", potId: P.voyage });
    if (!("writes" in outcome)) throw new Error("refused");
    expect(outcome.writes.map((w) => w.kind).sort()).toEqual(
      ["carriedEntry", "lineOverride", "monthClose", "pendingTransfer"].sort(),
    );
    expect(outcome.writes.find((w) => w.kind === "lineOverride")?.id).toBe(
      idFor("lineOverride", [L.electricite, NOV]),
    );
  });

  it("lateChangesIn equals the late changes it took in: novembre's −12 € into décembre, frozen by décembre's close", () => {
    const s = worldWithNovembre("closed");
    s.at("2027-01-06" as IsoDate);
    const late = monthInputFor(s.state, DEC).carried.filter(
      (c) => c.reason === "lateChange" && c.intoMonth === DEC,
    );
    expect(late.map((c) => [c.fromMonth, c.amount])).toEqual([[NOV, -1200]]);
    const response = closeOk(s, DEC, { kind: "carry" });
    expect(response.close.lateChangesIn).toEqual({ [NOV]: -1200 });
    // A close with no late change in freezes nothing.
    const t = worldWithNovembre("beforeClose");
    validateElectricite(t);
    expect(closeOk(t, NOV, { kind: "carry" }).close.lateChangesIn).toEqual({});
  });

  it("two devices' identical closes merge to one: the same records, ids and data", () => {
    const a = worldWithNovembre("beforeClose");
    const b = worldWithNovembre("beforeClose");
    b.ctx = {
      ...b.ctx,
      deviceId: "0193a5b2-7c00-7000-8000-0000000000d2" as Id,
      newId: () => "0193a5b2-7c00-7000-8000-ffffffffffff" as Id,
    };
    const wa = close(a, NOV, { kind: "pot", potId: P.voyage });
    const wb = close(b, NOV, { kind: "pot", potId: P.voyage });
    const byKey = (o: typeof wa) =>
      "writes" in o
        ? [...o.writes].sort((x: RecordWrite, y: RecordWrite) =>
            `${x.kind}:${x.id}` < `${y.kind}:${y.id}` ? -1 : 1,
          )
        : [];
    expect(byKey(wa).length).toBeGreaterThan(0);
    expect(byKey(wb)).toEqual(byKey(wa));
  });
});

it("a winning full split excludes the losing device's disjoint leftover instruction", () => {
  const pot = worldWithNovembre("beforeClose");
  const kept = worldWithNovembre("beforeClose");
  validateElectricite(pot);
  validateElectricite(kept);
  const a = closeOk(pot, NOV, { kind: "pot", potId: P.voyage });
  const b = closeOk(kept, NOV, { kind: "carry" });
  const leftover = b.carried.find((c) => c.reason === "leftover");
  if (!leftover || !a.pendingTransfer)
    throw new Error("Missing competing decisions");
  pot.put("carriedEntry", leftover);
  kept.put("pendingTransfer", a.pendingTransfer);
  const source = (s: TestStore) =>
    monthInputFor(s.state, DEC).carried.filter(
      (c) => c.fromMonth === NOV && c.reason === "leftover",
    );
  expect(source(pot)).toEqual([]);
  expect(source(kept)).toEqual([leftover]);
  expect(leftoverTransfers(kept, NOV)).toEqual([]);
  expect(leftoverTransfers(pot, NOV)).toEqual([a.pendingTransfer]);
  expect(closeOk(pot, NOV, { kind: "carry" }).carried).toEqual(a.carried);
  expect(closeOk(kept, NOV, { kind: "carry" }).pendingTransfer).toBeNull();
});

it.each([
  [null, null],
  [401, null],
  [null, 300],
])(
  "an already executed competing pot transfer (%s cents) cannot also be available next month (chosen part %s)",
  (amount, part) => {
    const pot = worldWithNovembre("beforeClose");
    const kept = worldWithNovembre("beforeClose");
    validateElectricite(pot);
    validateElectricite(kept);
    const a = closeOk(pot, NOV, {
      kind: "pot",
      potId: P.voyage,
      ...(amount === null ? {} : { amount }),
    });
    const b = closeOk(
      kept,
      NOV,
      part === null
        ? { kind: "carry" }
        : { kind: "pot", potId: P.voyage, amount: part },
    );
    const pending = a.pendingTransfer;
    if (!pending) throw new Error("Missing transfer");
    const done = pot.ok({
      type: "transfer.done",
      id: pending.id,
      body: { date: today },
    });
    kept.put("pendingTransfer", done.pendingTransfer);
    kept.put("transaction", { ...done.transaction, tags: [] });
    const remaining = b.close.snapshot.leftover - pending.amount;
    const carried = monthInputFor(kept.state, DEC).carried.filter(
      (c) => c.fromMonth === NOV && c.reason === "leftover",
    );
    expect(carried.map((c) => c.amount)).toEqual(remaining ? [remaining] : []);
    expect(leftoverTransfers(kept, NOV)).toEqual([done.pendingTransfer]);
    expect(
      kept.state
        .all("carriedEntry")
        .find((c) => c.fromMonth === NOV && c.reason === "leftover")?.amount,
    ).toBe(b.close.snapshot.leftover - (part ?? 0));
    kept.ok({ type: "transaction.delete", id: done.transaction.id });
    kept.ok({ type: "transaction.restore", id: done.transaction.id });
    const restored = monthInputFor(kept.state, DEC).carried.filter(
      (c) => c.fromMonth === NOV && c.reason === "leftover",
    );
    expect(restored.map((c) => c.amount)).toEqual(remaining ? [remaining] : []);
    expect(leftoverTransfers(kept, NOV)[0]?.doneAt).toBeTruthy();
  },
);
