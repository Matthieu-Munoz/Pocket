import { describe, expect, it } from "vitest";
import { createOnlineStore } from "./online";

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
