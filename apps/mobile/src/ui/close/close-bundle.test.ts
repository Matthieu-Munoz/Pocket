// The close on the local store (local-first, Task RMT1): the screen's state
// from `closeBundle`, and steps 2's table and equation from its preview, to
// the cent on the audit round's figures.
import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { upsertBody } from "@/data/test-fixtures";
import { worldStore } from "../home/test-store";
import { buildCloseState } from "./close-bundle";
import { closeLinesView, stepLinesView } from "./close-model";

const state = stateFromWorld(W);
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("the close's state from closeBundle", () => {
  it("novembre, closed: its equation is 126,40 €", () => {
    const s = buildCloseState(state, "2026-12-10" as IsoDate, "2026-11");
    if (s.kind !== "closed") throw new Error(`expected closed, got ${s.kind}`);
    const view = closeLinesView(s.close.snapshot, {
      lines: [...state.all("line")],
      groups: [...state.all("group")],
      firstMonth: s.firstMonth,
    });
    expect(plain(view.equation.result)).toBe("126,40 €");
  });

  it("décembre, open on 6 January: 777,82 €, Électricité and the insurance's provision skipped", async () => {
    const later = "2027-01-06" as IsoDate;
    const { store, setToday } = await worldStore();
    setToday(later);
    await store.run({ type: "automatic.materialize" });
    const s = buildCloseState(store.state, later, "2026-12");
    if (s.kind !== "open") throw new Error(`expected open, got ${s.kind}`);
    expect(s.firstMonth).toBe(false);
    const view = stepLinesView(s.preview, {
      lines: [...store.state.all("line")],
      groups: [...store.state.all("group")],
      firstMonth: s.firstMonth,
      overrides: s.overrides ?? [],
    });
    expect(plain(view.equation.result)).toBe("777,82 €");
    expect(s.preview.unresolved.map((d) => d.lineId).sort()).toEqual(
      [X.lines.electricite, X.lines.provision].sort(),
    );
  });

  it("a month not over says when it ends; a bad parameter is not found", () => {
    const s = buildCloseState(state, "2026-12-10" as IsoDate, "2026-12");
    expect(s).toMatchObject({ kind: "notOver" });
    expect(buildCloseState(state, "2026-12-10" as IsoDate, "nope")).toEqual({
      kind: "notFound",
    });
    expect(
      buildCloseState(state, "2026-12-10" as IsoDate, "2020-01" as MonthKey),
    ).toEqual({ kind: "notFound" });
  });

  it("a closed month gives its close and its late change: novembre's -12 € as the web shows it, -22 € after a 10 € expense into it", async () => {
    const { store } = await worldStore();
    const today = W.today as IsoDate;
    const before = buildCloseState(store.state, today, "2026-11");
    if (before.kind !== "closed") throw new Error(before.kind);
    expect(before.close.month).toBe("2026-11");
    // The web's figure on the same seed (services.json, months.test.ts).
    expect(before.lateChange).toBe(-1200);

    // An expense written into the closed month, offline on this phone.
    const out = await store.run({
      type: "transaction.upsert",
      id: "01939a00-0000-7000-8000-0000000c1101" as Id,
      body: upsertBody({
        date: "2026-11-20" as IsoDate,
        lineId: null,
        amount: 1000,
      }),
    });
    expect("error" in out).toBe(false);
    const after = buildCloseState(store.state, today, "2026-11");
    if (after.kind !== "closed") throw new Error(after.kind);
    expect(after.lateChange).toBe(-2200);
  });
});
