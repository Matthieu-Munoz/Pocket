// _Sans date fixe_ (sans-date round): what may carry the flag, _Déplacer_, and
// a close that leaves one undone.
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import { exportJsonSchema } from "../api/export";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { closeChanges } from "../engine/close-changes";
import { leftToSpend } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { NBSP } from "../format/money";
import { closeChangeTexts } from "../ui/close-changes";
import { closePreviewOf } from "../views/close";
import { monthInputFor } from "../views/month-input";
import { TestStore, txRow } from "../views/testing";
import { planRestoreOf } from "./plan-restore";
import type { CommandInput } from "./types";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const OP = "0193a5b2-7c00-7000-8000-00000000cc01" as Id;

let s: TestStore;
beforeEach(() => {
  s = new TestStore(W, TODAY);
});
const create = (over: Record<string, unknown> = {}): Line =>
  s.ok({
    type: "line.create",
    body: {
      groupId: X.groups.courses,
      name: "Coiffeur",
      kind: "spending",
      amount: 2500,
      frequency: "once",
      anchorMonth: DEC,
      startMonth: DEC,
      undated: true,
      ...over,
    },
  } as Extract<CommandInput, { type: "line.create" }>);
const pay = (lineId: Id, over = {}) =>
  s.put(
    "transaction",
    txRow({
      id: OP,
      accountId: X.accounts.compteCourant,
      lineId,
      amount: 2200,
      date: TODAY,
      ...over,
    }),
  );
const planned = (id: Id, month: MonthKey) =>
  s.state.all("lineOverride").find((o) => o.lineId === id && o.month === month)
    ?.amount;
const forecast = (month: MonthKey) =>
  leftToSpend(monthInputFor(s.state, month), TODAY).forecast;
const undoable = (
  command: Extract<CommandInput, { type: "line.postpone" }>,
) => {
  const before = s.state;
  const outcome = s.run(command);
  if ("error" in outcome) throw new Error(outcome.message);
  const undo = planRestoreOf(before, outcome.writes);
  if (!undo) throw new Error("no undo");
  return { result: outcome.result, undo };
};

describe("the flag", () => {
  it("is refused on a bill, a weekly line, one that carries over", () => {
    for (const body of [
      { kind: "bill", dueDay: 5 },
      { frequency: "weekly" },
      { frequency: "monthly", rollover: true },
      { catchesUnplanned: true, frequency: "monthly" },
    ])
      expect(() => create(body), JSON.stringify(body)).toThrow();
  });

  it("isn't written when off", () => {
    expect("undated" in create({ undated: false })).toBe(false);
  });

  it("goes when the line becomes something else, and is refused if asked for", () => {
    const { id } = create();
    const bill = { kind: "bill" as const, dueDay: 5 };
    expect(
      s.run({ type: "line.patch", id, body: { ...bill, undated: true } }),
    ).toHaveProperty("error");
    s.ok({ type: "line.patch", id, body: bill });
    expect(s.get("line", id)).toMatchObject({ kind: "bill", undated: false });
  });

  it("is one choice on a saved _Une seule fois_ line", () => {
    const { id } = create({ undated: undefined });
    s.ok({ type: "line.patch", id, body: { undated: true } });
    expect(s.get("line", id)).toMatchObject({
      undated: true,
      frequency: "once",
      anchorMonth: DEC,
    });
  });

  it("goes through the export file", () => {
    const line = create();
    expect(exportJsonSchema.shape.lines.parse([line])[0]?.undated).toBe(true);
  });
});

describe("_Déplacer_", () => {
  it("a one-time purchase changes month, with the amount it had there; undone whole", () => {
    const { id } = create();
    s.ok({
      type: "lineOverride.put",
      lineId: id,
      month: DEC,
      body: { amount: 3000 },
    });
    const dec = forecast(DEC);
    const { result, undo } = undoable({
      type: "line.postpone",
      id,
      month: DEC,
    });
    expect(result).toEqual({ lineId: id, month: JAN });
    expect(s.get("line", id)).toMatchObject({
      anchorMonth: JAN,
      startMonth: JAN,
      undated: true,
    });
    expect(planned(id, DEC)).toBeUndefined();
    expect(planned(id, JAN)).toBe(3000);
    expect(forecast(DEC)).toBe(dec + 3000);
    s.ok(undo);
    expect(s.get("line", id)?.anchorMonth).toBe(DEC);
    expect(planned(id, DEC)).toBe(3000);
    expect(forecast(DEC)).toBe(dec);
  });

  it("a recurring one skips the month and leaves a one-time copy in the next", () => {
    const { id } = create({ frequency: "every3" });
    const { result, undo } = undoable({
      type: "line.postpone",
      id,
      month: DEC,
    });
    expect(result.lineId).not.toBe(id);
    expect(planned(id, DEC)).toBe(0);
    expect(s.get("line", result.lineId)).toMatchObject({
      name: "Coiffeur",
      frequency: "once",
      anchorMonth: JAN,
      amount: 2500,
      undated: true,
    });
    s.ok(undo);
    expect(s.get("line", result.lineId)).toBeNull();
    expect(planned(id, DEC)).toBeUndefined();
    // Again after _Annuler_: the first copy's id is taken by its tombstone.
    s.ok({ type: "line.postpone", id, month: DEC });
  });

  it("one planned every month is only skipped: no second one in January", () => {
    const { id } = create({ frequency: "monthly" });
    const count = s.all("line").length;
    s.ok({ type: "line.postpone", id, month: DEC });
    expect(planned(id, DEC)).toBe(0);
    expect(s.all("line")).toHaveLength(count);
  });

  it("is refused once made, in a month without it, and on any other line", () => {
    const { id } = create();
    const run = (over = {}) =>
      s.run({ type: "line.postpone", id, month: DEC, ...over });
    expect(run({ month: JAN })).toHaveProperty("error");
    expect(run({ month: "2026-11" })).toHaveProperty("error");
    expect(run({ id: X.lines.courses })).toHaveProperty("error");
    pay(id);
    expect(run()).toHaveProperty("error");
  });
});

describe("a close with one not made", () => {
  const closeDecember = () => {
    s.at("2027-01-06" as IsoDate);
    const preview = closePreviewOf(s.state, DEC, s.ctx.today);
    if ("error" in preview) throw new Error(preview.message);
    return s.run({
      type: "month.close",
      month: DEC,
      body: {
        leftoverChoice: preview.leftover === 0 ? null : { kind: "carry" },
      },
    });
  };

  it("is refused when one came, or was answered, after the review", () => {
    s.at("2027-01-06" as IsoDate);
    const read = () => {
      const preview = closePreviewOf(s.state, DEC, s.ctx.today);
      if ("error" in preview) throw new Error(preview.message);
      return preview;
    };
    const submit = (expected: ReturnType<typeof read>) =>
      s.run({
        type: "month.close",
        month: DEC,
        body: { leftoverChoice: { kind: "carry" } },
        expected,
      });
    const refused = {
      error: "conflict",
      message: CONFLICT_MESSAGES.changedClose,
    };
    const before = read();
    const { id } = create();
    const asked = read();
    // The leftover doesn't move: one not made counts 0.
    expect(asked.leftover).toBe(before.leftover);
    expect(submit(before)).toEqual(refused);
    pay(id);
    const made = read();
    expect(submit(asked)).toEqual(refused);
    expect(
      closeChangeTexts(
        closeChanges(before, asked),
        () => "Coiffeur",
        "janvier",
      ),
    ).toEqual([`Coiffeur${NBSP}: à confirmer`]);
    expect(
      closeChangeTexts(closeChanges(asked, made), () => "Coiffeur", "janvier"),
    ).toEqual([`Coiffeur${NBSP}: 22${NBSP}€ confirmés`]);
    expect(submit(made)).toHaveProperty("result");
  });

  it("records it as skipped, and reopening plans it again", () => {
    const { id } = create();
    const outcome = closeDecember();
    if ("error" in outcome) throw new Error(outcome.message);
    expect(planned(id, DEC)).toBe(0);
    s.ok({ type: "month.reopen", month: DEC });
    expect(planned(id, DEC)).toBeUndefined();
    expect(s.get("line", id)?.anchorMonth).toBe(DEC);
  });

  it("leaves a made one as it is", () => {
    const { id } = create();
    pay(id);
    const outcome = closeDecember();
    if ("error" in outcome) throw new Error(outcome.message);
    expect(planned(id, DEC)).toBeUndefined();
  });
});
