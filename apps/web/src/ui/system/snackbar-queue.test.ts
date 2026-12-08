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

describe("SnackbarQueue", () => {
  it("shows one at a time and queues the rest, so an earlier undo is never lost", () => {
    const q = new SnackbarQueue();
    q.push({ message: "Ligne archivée" });
    q.push({ message: "Dépense supprimée" });
    expect(q.current?.message).toBe("Ligne archivée");
    q.dismiss(q.current?.id ?? -1);
    expect(q.current?.message).toBe("Dépense supprimée");
    q.dismiss(q.current?.id ?? -1);
    expect(q.current).toBeNull();
  });

  it("ignores a stale dismiss for a snackbar already gone", () => {
    const q = new SnackbarQueue();
    q.push({ message: "A" });
    const first = q.current?.id ?? -1;
    q.dismiss(first);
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
