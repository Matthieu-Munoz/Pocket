import { describe, expect, it } from "vitest";
import {
  SnackbarClock,
  SnackbarQueue,
  snackbarDuration,
} from "./snackbar-queue";

describe("snackbar timing", () => {
  it("keeps an undo for 8 s and a plain message for 4 s", () => {
    expect(
      snackbarDuration({
        message: "Ligne archivée",
        action: { label: "Annuler", onAction() {} },
      }),
    ).toBe(8000);
    expect(snackbarDuration({ message: "Juillet clôturé" })).toBe(4000);
  });
});

describe("SnackbarQueue (R2: one at a time, a new one replaces it)", () => {
  it("replaces the current snackbar; the replaced one leaves", () => {
    const q = new SnackbarQueue();
    const undo = { label: "Annuler", onAction() {} };
    q.push({ message: "Dépense supprimée", action: undo });
    q.push({ message: "Ligne archivée" });
    expect(q.current?.message).toBe("Ligne archivée");
    expect(q.leaving?.message).toBe("Dépense supprimée");
  });

  it("never runs the replaced snackbar's action: the first change stands", () => {
    const q = new SnackbarQueue();
    let undone = false;
    q.push({
      message: "Dépense supprimée",
      action: { label: "Annuler", onAction: () => (undone = true) },
    });
    q.push({ message: "Dépense supprimée" });
    q.finishLeaving(q.leaving?.id ?? -1);
    expect(undone).toBe(false);
    expect(q.leaving).toBeNull();
  });

  it("lets a dismissed snackbar leave, then clears it", () => {
    const q = new SnackbarQueue();
    q.push({ message: "A" });
    const id = q.current?.id ?? -1;
    q.dismiss(id);
    expect(q.current).toBeNull();
    expect(q.leaving?.id).toBe(id);
    q.finishLeaving(id);
    expect(q.leaving).toBeNull();
  });

  it("ignores a stale dismiss for a snackbar already replaced", () => {
    const q = new SnackbarQueue();
    q.push({ message: "A" });
    const first = q.current?.id ?? -1;
    q.push({ message: "B" });
    q.dismiss(first);
    expect(q.current?.message).toBe("B");
  });

  it("notifies listeners on every change", () => {
    const q = new SnackbarQueue();
    let calls = 0;
    const off = q.subscribe(() => calls++);
    q.push({ message: "A" });
    q.dismiss(q.current?.id ?? -1);
    off();
    q.push({ message: "B" });
    expect(calls).toBe(2);
  });
});

describe("SnackbarClock (each phase gets its full time; a pause keeps what is left)", () => {
  const undo = {
    message: "Ligne archivée",
    action: { label: "Annuler", onAction() {} },
  };
  const exit = 150;

  it("gives the exit fade its whole duration after the snackbar times out", () => {
    const clock = new SnackbarClock(undo, false, exit);
    expect(clock.start(0, false)).toBe(8000);
    clock.stop(8000);
    // dismiss(): the same instance re-renders as the leaving copy.
    expect(clock.start(8000, true)).toBe(exit);
  });

  it("gives the exit fade its duration, not the show time left, after Annuler", () => {
    const clock = new SnackbarClock(undo, false, exit);
    clock.start(0, false);
    clock.stop(1000);
    expect(clock.start(1000, true)).toBe(exit);
  });

  it("resumes a paused snackbar with the time it had left", () => {
    const clock = new SnackbarClock(undo, false, exit);
    clock.start(0, false);
    clock.stop(3000);
    expect(clock.start(10_000, false)).toBe(5000);
  });

  it("starts a snackbar mounted as leaving with the exit duration", () => {
    const clock = new SnackbarClock(undo, true, exit);
    expect(clock.start(0, true)).toBe(exit);
    clock.stop(100);
    expect(clock.start(100, true)).toBe(50);
  });
});
