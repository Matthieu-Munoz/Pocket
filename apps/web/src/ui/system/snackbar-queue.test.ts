import { describe, expect, it } from "vitest";
import { SnackbarQueue, snackbarDuration } from "./snackbar-queue";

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
