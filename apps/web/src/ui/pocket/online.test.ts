import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_SILENCE_MS,
  createApiHealth,
  createOnlineStore,
  PING_EVERY_MS,
} from "./online";

class FakeWindow extends EventTarget {
  navigator = { onLine: true };
}

describe("online store", () => {
  it("reads navigator.onLine and follows online/offline events", () => {
    const win = new FakeWindow();
    const store = createOnlineStore(win);
    expect(store.getSnapshot()).toBe(true);
    const seen: boolean[] = [];
    const off = store.subscribe(() => seen.push(store.getSnapshot()));
    win.navigator.onLine = false;
    win.dispatchEvent(new Event("offline"));
    win.navigator.onLine = true;
    win.dispatchEvent(new Event("online"));
    off();
    win.navigator.onLine = false;
    win.dispatchEvent(new Event("offline"));
    expect(seen).toEqual([false, true]);
  });

  it("is online on the server", () => {
    expect(createOnlineStore(undefined).getServerSnapshot()).toBe(true);
    expect(createOnlineStore(undefined).getSnapshot()).toBe(true);
  });
});

describe("API silent for more than 10 s (patterns § Web: online only)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("turns offline when a request has gone unanswered for 10 s", () => {
    const health = createApiHealth();
    const store = createOnlineStore(new FakeWindow(), health);
    const seen: boolean[] = [];
    store.subscribe(() => seen.push(store.getSnapshot()));
    health.track();
    vi.advanceTimersByTime(API_SILENCE_MS - 1);
    expect(store.getSnapshot()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot()).toBe(false);
    expect(seen).toEqual([false]);
  });

  it("stays online when the API answers in time, even with an error status", () => {
    const health = createApiHealth();
    const store = createOnlineStore(new FakeWindow(), health);
    const done = health.track();
    vi.advanceTimersByTime(4000);
    done("answered");
    vi.advanceTimersByTime(API_SILENCE_MS * 2);
    expect(store.getSnapshot()).toBe(true);
  });

  it("counts a failed request as silence that lasts until the API answers", () => {
    const health = createApiHealth();
    const store = createOnlineStore(new FakeWindow(), health);
    health.track()("unanswered");
    vi.advanceTimersByTime(API_SILENCE_MS);
    expect(store.getSnapshot()).toBe(false);
    health.track()("answered");
    expect(store.getSnapshot()).toBe(true);
  });

  it("pings while silent and comes back online when the ping is answered", async () => {
    let up = false;
    const ping = vi.fn(async () => up);
    const health = createApiHealth({ ping });
    const store = createOnlineStore(new FakeWindow(), health);
    health.track();
    vi.advanceTimersByTime(API_SILENCE_MS);
    expect(store.getSnapshot()).toBe(false);
    await vi.advanceTimersByTimeAsync(PING_EVERY_MS);
    expect(ping).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toBe(false);
    up = true;
    await vi.advanceTimersByTimeAsync(PING_EVERY_MS);
    expect(store.getSnapshot()).toBe(true);
    await vi.advanceTimersByTimeAsync(PING_EVERY_MS * 3);
    expect(ping).toHaveBeenCalledTimes(2);
  });

  it("is offline when the browser is, whatever the API did", () => {
    const win = new FakeWindow();
    const health = createApiHealth();
    const store = createOnlineStore(win, health);
    health.track()("answered");
    win.navigator.onLine = false;
    expect(store.getSnapshot()).toBe(false);
  });
});
