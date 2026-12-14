// What the close and the reopen do once asked (month-close.md § States:
// Error on close, Reopen, Offline; § Step 3's _On Clôturer novembre_): the
// close's success (CONFIRM, the snackbar, leaving after 600 ms), its failures
// (no answer or a 5xx: _Le serveur ne répond pas…_ with _Réessayer_; a
// refusal, the queued ops' one included: its sentence, no retry), the flow
// pinned on screen while it runs; the summary's overflow item, the dialog's
// buttons, the reopen offline and refused.
import {
  ApiError,
  type CloseResponse,
  ERROR_MESSAGES,
  type MonthClose,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { QUEUED_AT_CLOSE, queuedAtCloseText } from "@/data/close";
import { bootstrapFixture, month } from "@/data/test-fixtures";
import {
  CLOSED_PAUSE_MS,
  canSync,
  closedSummaryActions,
  leavingOnce,
  runCloseRequest,
  whenCaughtUp,
} from "./close-actions";

const NOV = month("2026-11");
const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const quiet = () => {};

const answer = (amount: number | null): CloseResponse => {
  const close = bootstrapFixture().closes.find(
    (c) => c.month === NOV,
  ) as MonthClose;
  const pending = bootstrapFixture().pendingTransfers[0];
  return {
    close,
    carried: [],
    pendingTransfer:
      amount === null || !pending ? null : { ...pending, amount },
  };
};

function closeRun(send: () => Promise<CloseResponse>) {
  return {
    send: vi.fn(send),
    show: vi.fn(),
    closed: vi.fn(),
    leave: vi.fn(),
    later: vi.fn(),
    pin: vi.fn(),
    retry: vi.fn(),
    settled: vi.fn(),
    report: quiet,
  };
}

describe("runCloseRequest", () => {
  it("closed: CONFIRM and task_alt, _Novembre clôturé. Virement à faire : 126,40 €._, then leaves after 600 ms", async () => {
    const run = closeRun(() => Promise.resolve(answer(12640)));
    runCloseRequest(NOV, run);
    expect(run.pin).toHaveBeenCalledWith(true);
    await flush();
    expect(run.closed).toHaveBeenCalledOnce();
    expect(run.show).toHaveBeenCalledOnce();
    expect(run.show.mock.calls[0]?.[0].message.replace(/[  ]/g, " ")).toBe(
      "Novembre clôturé. Virement à faire : 126,40 €.",
    );
    expect(run.show.mock.calls[0]?.[0].action).toBeUndefined();
    expect(run.later).toHaveBeenCalledWith(run.leave, CLOSED_PAUSE_MS);
    expect(CLOSED_PAUSE_MS).toBe(600);
    // Stays pinned: the screen leaves with the flow on it.
    expect(run.pin).not.toHaveBeenCalledWith(false);
    expect(run.settled).toHaveBeenCalledOnce();
  });

  it("nothing to a pot: _Novembre clôturé_", async () => {
    const run = closeRun(() => Promise.resolve(answer(null)));
    runCloseRequest(NOV, run);
    await flush();
    expect(run.show.mock.calls[0]?.[0].message).toBe("Novembre clôturé");
  });

  it.each([
    ["no answer", new ApiError(0, "network", "fetch failed")],
    ["a 5xx", new ApiError(503, "server", "boom")],
    ["not an ApiError", new Error("socket hang up")],
  ])(
    "%s: _Le serveur ne répond pas…_ with _Réessayer_, which closes again; the flow unpinned",
    async (_, error) => {
      const run = closeRun(() => Promise.reject(error));
      runCloseRequest(NOV, run);
      await flush();
      expect(run.closed).not.toHaveBeenCalled();
      expect(run.later).not.toHaveBeenCalled();
      expect(run.pin).toHaveBeenLastCalledWith(false);
      expect(run.show).toHaveBeenCalledOnce();
      const shown = run.show.mock.calls[0]?.[0];
      expect(shown?.message).toBe(ERROR_MESSAGES.network);
      expect(shown?.message).toBe(
        "Le serveur ne répond pas. Réessaie dans un moment.",
      );
      expect(shown?.action?.label).toBe("Réessayer");
      shown?.action?.onPress();
      expect(run.retry).toHaveBeenCalledOnce();
      expect(run.settled).toHaveBeenCalledOnce();
    },
  );

  it("ops still queued: their sentence, no retry", async () => {
    const run = closeRun(() =>
      Promise.reject(new ApiError(0, QUEUED_AT_CLOSE, queuedAtCloseText(2))),
    );
    runCloseRequest(NOV, run);
    await flush();
    expect(run.show).toHaveBeenCalledWith({
      message: "2 opérations pas encore envoyées seront comptées à l’envoi.",
      action: undefined,
    });
    expect(run.pin).toHaveBeenLastCalledWith(false);
  });

  it("a refusal (409 _Clôture d’abord octobre._): its message, no retry", async () => {
    const run = closeRun(() =>
      Promise.reject(new ApiError(409, "conflict", "Clôture d’abord octobre.")),
    );
    runCloseRequest(NOV, run);
    await flush();
    expect(run.show).toHaveBeenCalledWith({
      message: "Clôture d’abord octobre.",
      action: undefined,
    });
  });
});

function summaryRun(over: {
  blockedBy?: ReturnType<typeof month> | null;
  online?: boolean;
  send?: () => Promise<unknown>;
  retryUnsent?: () => void;
}) {
  const blockedBy = over.blockedBy ?? null;
  return {
    month: NOV,
    reopen: {
      label: blockedBy ? "Rouvre d’abord décembre." : "Rouvrir",
      blockedBy,
    },
    online: over.online ?? true,
    show: vi.fn(),
    setMenu: vi.fn(),
    setAsking: vi.fn(),
    send: vi.fn(over.send ?? (() => Promise.resolve({}))),
    busy: { current: false },
    retryUnsent: over.retryUnsent ?? vi.fn(),
    report: quiet,
  };
}

describe("the close with Cloud Sync on (local-first: caught up first)", () => {
  it("not caught up: _Disponible en ligne_, no retry, nothing written, the flow released", async () => {
    const write = vi.fn(() => Promise.resolve(answer(null)));
    const run = closeRun(() => whenCaughtUp(async () => false, write));
    runCloseRequest(NOV, run);
    await flush();
    expect(write).not.toHaveBeenCalled();
    expect(run.closed).not.toHaveBeenCalled();
    expect(run.show).toHaveBeenCalledWith({
      message: "Disponible en ligne",
      action: undefined,
    });
    expect(run.pin).toHaveBeenLastCalledWith(false);
  });

  it("caught up: the close is written, then the usual snackbar", async () => {
    const write = vi.fn(() => Promise.resolve(answer(null)));
    const run = closeRun(() => whenCaughtUp(async () => true, write));
    runCloseRequest(NOV, run);
    await flush();
    expect(write).toHaveBeenCalledOnce();
    expect(run.closed).toHaveBeenCalledOnce();
  });

  it("the button can try with sync off always, with sync on unless offline, expired or turned off elsewhere", () => {
    expect(canSync({ state: "local" })).toBe(true);
    expect(canSync({ state: "idle" })).toBe(true);
    expect(canSync({ state: "sending" })).toBe(true);
    expect(canSync({ state: "failed" })).toBe(true);
    expect(canSync({ state: "offline" })).toBe(false);
    expect(canSync({ state: "expired" })).toBe(false);
    expect(canSync({ state: "syncOff" })).toBe(false);
  });
});

describe("closedSummaryActions", () => {
  it("the overflow's _Rouvrir_: the menu closes and the dialog opens", () => {
    const run = summaryRun({});
    closedSummaryActions(run).menuItem();
    expect(run.setMenu).toHaveBeenCalledWith(false);
    expect(run.setAsking).toHaveBeenCalledWith(true);
    expect(run.show).not.toHaveBeenCalled();
    expect(run.send).not.toHaveBeenCalled();
  });

  it("a later month closed: _Rouvre d’abord décembre._ as a snackbar, no dialog", () => {
    const run = summaryRun({ blockedBy: month("2026-12") });
    closedSummaryActions(run).menuItem();
    expect(run.setMenu).toHaveBeenCalledWith(false);
    expect(run.show).toHaveBeenCalledWith({
      message: "Rouvre d’abord décembre.",
    });
    expect(run.setAsking).not.toHaveBeenCalled();
    expect(run.send).not.toHaveBeenCalled();
  });

  it("the dialog's _Rouvrir_: the dialog closes and novembre is reopened, once while it runs", async () => {
    const run = summaryRun({});
    const actions = closedSummaryActions(run);
    actions.confirm();
    actions.confirm();
    expect(run.setAsking).toHaveBeenCalledWith(false);
    expect(run.send).toHaveBeenCalledOnce();
    expect(run.send).toHaveBeenCalledWith(NOV);
    await flush();
    expect(run.busy.current).toBe(false);
    expect(run.show).not.toHaveBeenCalled();
  });

  it("_Annuler_: the dialog closes, nothing reopened", () => {
    const run = summaryRun({});
    closedSummaryActions(run).cancel();
    expect(run.setAsking).toHaveBeenCalledWith(false);
    expect(run.send).not.toHaveBeenCalled();
  });

  it("offline: _Disponible en ligne_, nothing sent", () => {
    const run = summaryRun({ online: false });
    closedSummaryActions(run).confirm();
    expect(run.show).toHaveBeenCalledWith({ message: "Disponible en ligne" });
    expect(run.send).not.toHaveBeenCalled();
  });

  it("refused by the server (_Rouvre d’abord décembre._): its message; no answer: _Le serveur ne répond pas…_", async () => {
    const refused = summaryRun({
      send: () =>
        Promise.reject(
          new ApiError(409, "conflict", "Rouvre d’abord décembre."),
        ),
    });
    closedSummaryActions(refused).confirm();
    await flush();
    expect(refused.show).toHaveBeenCalledWith({
      message: "Rouvre d’abord décembre.",
    });
    const down = summaryRun({
      send: () => Promise.reject(new ApiError(0, "network", "x")),
    });
    closedSummaryActions(down).confirm();
    await flush();
    expect(down.show).toHaveBeenCalledWith({
      message: ERROR_MESSAGES.network,
    });
    expect(down.busy.current).toBe(false);
  });
});

describe("closedSummaryActions, ops still unsent", () => {
  it("refused for unsent ops: the reopen's own sentence with _Réessayer_, which sends them (the sync sheet's retry)", async () => {
    const retryUnsent = vi.fn();
    const run = summaryRun({
      retryUnsent,
      send: () =>
        Promise.reject(
          new ApiError(
            0,
            "queued",
            "1 opération pas encore envoyée : envoie-la avant de rouvrir.",
          ),
        ),
    });
    closedSummaryActions(run).confirm();
    await flush();
    expect(run.show).toHaveBeenCalledOnce();
    const shown = run.show.mock.calls[0]?.[0];
    expect(shown.message).toBe(
      "1 opération pas encore envoyée : envoie-la avant de rouvrir.",
    );
    expect(shown.action.label).toBe("Réessayer");
    expect(retryUnsent).not.toHaveBeenCalled();
    shown.action.onPress();
    expect(retryUnsent).toHaveBeenCalledOnce();
    expect(run.busy.current).toBe(false);
  });
});

describe("leavingOnce", () => {
  // The flow leaves 600 ms after its close, or sooner on back: once only, and
  // the pause's timer goes with the screen.
  const timers = () => {
    const pending = new Map<number, () => void>();
    let next = 0;
    return {
      pending,
      set: vi.fn((run: () => void, _ms: number) => {
        next += 1;
        pending.set(next, run);
        return next;
      }),
      clear: vi.fn((id: number) => {
        pending.delete(id);
      }),
      fire: () => {
        for (const [id, run] of [...pending]) {
          pending.delete(id);
          run();
        }
      },
    };
  };

  it("the pause runs out: leaves once; a back afterwards leaves no more", () => {
    const t = timers();
    const leave = vi.fn();
    const l = leavingOnce(leave, t);
    l.later(l.leave, CLOSED_PAUSE_MS);
    expect(t.set).toHaveBeenCalledWith(expect.any(Function), CLOSED_PAUSE_MS);
    t.fire();
    l.leave();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("back during the pause: leaves at once, the timer cleared, so it doesn't leave again", () => {
    const t = timers();
    const leave = vi.fn();
    const l = leavingOnce(leave, t);
    l.later(l.leave, CLOSED_PAUSE_MS);
    l.leave();
    expect(leave).toHaveBeenCalledOnce();
    expect(t.clear).toHaveBeenCalledOnce();
    expect(t.pending.size).toBe(0);
    t.fire();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("the screen goes during the pause: the timer is cleared", () => {
    const t = timers();
    const leave = vi.fn();
    const l = leavingOnce(leave, t);
    l.later(l.leave, CLOSED_PAUSE_MS);
    l.dispose();
    expect(t.pending.size).toBe(0);
    t.fire();
    expect(leave).not.toHaveBeenCalled();
  });
});
