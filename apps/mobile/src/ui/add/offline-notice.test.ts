import { describe, expect, it } from "vitest";
import { createOfflineNotice } from "./offline-notice";

// The relay sync's status (local-first): the outbox is what waits.
const offline = (outbox: number) => ({ state: "offline", outbox }) as const;
const idle = { state: "idle", outbox: 0 } as const;

describe("offline notice (patterns § Offline: the first save only)", () => {
  it("airplane mode, three expenses: the snackbar shows once", () => {
    const notice = createOfflineNotice();
    notice.status(offline(0));
    expect(notice.saved(true)).toBe(true);
    notice.status(offline(1));
    expect(notice.saved(true)).toBe(false);
    notice.status(offline(2));
    expect(notice.saved(true)).toBe(false);
  });

  it("back online and sent: the next offline period shows it again", () => {
    const notice = createOfflineNotice();
    expect(notice.saved(true)).toBe(true);
    notice.status(idle);
    notice.status(offline(0));
    expect(notice.saved(true)).toBe(true);
  });

  it("Add opened later on an empty queue: the period that queued it has ended", () => {
    const notice = createOfflineNotice();
    expect(notice.saved(true)).toBe(true);
    // Synced while Add was closed; offline again when Add opens.
    notice.status(offline(0));
    expect(notice.saved(true)).toBe(true);
  });

  it("still waiting to send (sending, still offline): the period goes on", () => {
    const notice = createOfflineNotice();
    expect(notice.saved(true)).toBe(true);
    notice.status({ state: "sending", outbox: 1 });
    notice.status(offline(1));
    expect(notice.saved(true)).toBe(false);
  });

  it("sync off: never the notice, nothing is sent (09-content)", () => {
    const notice = createOfflineNotice();
    notice.status({ state: "local", outbox: 0 });
    expect(notice.saved(false)).toBe(false);
  });

  it("a save that went online ends the period, and shows nothing", () => {
    const notice = createOfflineNotice();
    expect(notice.saved(true)).toBe(true);
    expect(notice.saved(false)).toBe(false);
    expect(notice.saved(true)).toBe(true);
  });
});
