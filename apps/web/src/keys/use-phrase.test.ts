// The words changed in one tab (made, noted, changed, a rotation): every
// other tab of the browser reads them again.
import { afterEach, describe, expect, it, vi } from "vitest";
import { PHRASE_CHANNEL, phraseChanged } from "./use-phrase";

afterEach(() => vi.unstubAllGlobals());

describe("phraseChanged", () => {
  it("tells this tab and the browser's other tabs", async () => {
    const here = vi.fn();
    vi.stubGlobal("window", { dispatchEvent: here });
    const otherTab = new BroadcastChannel(PHRASE_CHANNEL);
    const heard = new Promise((resolve) => {
      otherTab.onmessage = (e) => resolve(e.data);
    });
    phraseChanged();
    expect(here).toHaveBeenCalled();
    await expect(heard).resolves.toBe("changed");
    otherTab.close();
  });
});
