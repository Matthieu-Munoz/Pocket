// Home's data from the browser's store (plan, Task WT1): the shared bundle
// (`homeBundle`) in the shapes the screen reads, the golden figures of the
// example world included.
import { homeBundle, type IsoDate } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { homeDataFrom, homeMonthParam } from "./home-local";

const today = "2026-12-10" as IsoDate;
const state = stateFromWorld(exampleWorld);

describe("homeDataFrom", () => {
  it("décembre on the example world: 507,85 € forecast from 785,65 € available", () => {
    const data = homeDataFrom(homeBundle(state, { today }));
    if (data.kind !== "month") throw new Error("expected a month");
    expect(data.info.month).toBe("2026-12");
    expect(data.current).toBe("2026-12");
    expect(data.forecast?.hero.amount).toBe(50785);
    expect(data.forecast?.availableText).toMatch(
      /785,65.€ à répartir sur 26 jours/,
    );
    expect(data.forecast?.remainingText).toMatch(/277,80.€ encore prévus/);
    // No loan takes a validated item.
    const kinds = new Map(exampleWorld.accounts.map((a) => [a.id, a.kind]));
    expect(data.accounts.length).toBeGreaterThan(0);
    for (const a of data.accounts) expect(kinds.get(a.id)).not.toBe("loan");
    // Pots with what each can still give.
    for (const p of data.pots) expect(typeof p.available).toBe("number");
    // Exactly one pending transfer: the banner reads it as its row does.
    expect(data.pendingOne === null).toBe(data.pendingTransfers.length !== 1);
  });

  it("another month by its parameter; an unknown one is today's", () => {
    const nov = homeDataFrom(
      homeBundle(state, { today, month: homeMonthParam("2026-11") }),
    );
    expect(nov.kind === "month" && nov.info.month).toBe("2026-11");
    expect(nov.kind === "month" && nov.forecast).toBeNull();
    const bad = homeDataFrom(
      homeBundle(state, { today, month: homeMonthParam(["nope"]) }),
    );
    expect(bad.kind === "month" && bad.info.month).toBe("2026-12");
  });

  it("before setup: Commencer, or Reprendre at the step left", () => {
    const fresh = stateFromWorld({
      ...exampleWorld,
      settings: {
        ...exampleWorld.settings,
        setupDoneAt: null,
        setupStep: null,
      },
    });
    expect(homeDataFrom(homeBundle(fresh, { today }))).toEqual({
      kind: "setup",
      resume: true,
      href: "/setup/start-day",
    });
    const halfway = stateFromWorld({
      ...exampleWorld,
      settings: {
        ...exampleWorld.settings,
        setupDoneAt: null,
        setupStep: "start-day",
      },
    });
    expect(homeDataFrom(homeBundle(halfway, { today }))).toEqual({
      kind: "setup",
      resume: false,
      href: "/setup/start-day",
    });
  });
});
