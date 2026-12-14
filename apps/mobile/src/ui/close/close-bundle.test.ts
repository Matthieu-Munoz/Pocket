// The close on the local store (local-first, Task RMT1): the screen's state
// from `closeBundle`, and steps 2's table and equation from its preview, to
// the cent on the audit round's figures.
import type { IsoDate, MonthKey } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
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

  it("a closed month gives its close and its late change", () => {
    const closed = W.closes.find((c) => c.reopenedAt === null);
    if (!closed) throw new Error("the world has a close");
    const s = buildCloseState(state, "2026-12-10" as IsoDate, closed.month);
    expect(s).toMatchObject({ kind: "closed" });
    if (s.kind === "closed") {
      expect(s.close.month).toBe(closed.month);
      expect(s.lateChange === null || typeof s.lateChange === "number").toBe(
        true,
      );
    }
  });
});
