import type { Id, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { heroVoice, heroVoiceStart, homeHref } from "./home-view";

const m = (s: string) => s as MonthKey;
const LINE = "11111111-1111-4111-8111-111111111111" as Id;

describe("homeHref (home.md: `/` and `/?month=`)", () => {
  it("is `/` for the current month and carries any other", () => {
    expect(homeHref(m("2026-12"), m("2026-12"))).toBe("/");
    expect(homeHref(m("2026-11"), m("2026-12"))).toBe("/?month=2026-11");
  });
});

describe("links out of Home (home.md § Interactions)", () => {
  it("opens a line's operations for the month shown, the rows that count for it", () => {
    expect(lineActivityHref(LINE, m("2026-12"))).toBe(
      `/activity?month=2026-12&period=counted#focus=${LINE}`,
    );
  });

  it("opens hors plan on the rows counted for the month, whatever their dates", () => {
    expect(unplannedActivityHref(m("2026-12"))).toBe(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
  });
});

describe("heroVoice: the hero speaks only after the user's own change", () => {
  const DEC = m("2026-12");
  const shown = (month: MonthKey, text: string) =>
    ({ kind: "shown", month, text }) as const;
  const changed = { kind: "changed" } as const;

  it("says nothing on arrival", () => {
    expect(heroVoiceStart(DEC, "785,65").said).toBe("");
  });

  it("a server answer that keeps the figure ends the wait (a move between spending lines)", () => {
    let v = heroVoiceStart(DEC, "785,65");
    v = heroVoice(v, changed);
    v = heroVoice(v, shown(DEC, "785,65"));
    v = heroVoice(v, { kind: "answered" });
    expect(v).toEqual({
      month: DEC,
      text: "785,65",
      expecting: false,
      said: "",
    });
    // A later figure nobody here changed stays silent.
    v = heroVoice(v, shown(DEC, "770,00"));
    expect(v.said).toBe("");
  });

  it("says the new figure once after a validate, skip, move or undo", () => {
    let v = heroVoiceStart(DEC, "785,65");
    v = heroVoice(v, changed);
    // The refresh hasn't come back yet: the same figure, nothing to say.
    v = heroVoice(v, shown(DEC, "785,65"));
    expect(v.said).toBe("");
    v = heroVoice(v, shown(DEC, "782,45"));
    expect(v.said).toBe("782,45");
    // Said once: the next figure without a change of the user's is silent.
    v = heroVoice(v, shown(DEC, "780,00"));
    expect(v.said).toBe("");
  });

  it("never speaks on a month switch, even right after a change", () => {
    let v = heroVoiceStart(DEC, "785,65");
    expect(heroVoice(v, shown(m("2027-01"), "582,35")).said).toBe("");
    v = heroVoice(v, changed);
    v = heroVoice(v, shown(m("2027-01"), "582,35"));
    expect(v.said).toBe("");
    // The switch drops the pending change: back on décembre, still silent.
    v = heroVoice(v, shown(DEC, "782,45"));
    expect(v.said).toBe("");
  });

  it("stays silent when the figure changes without the user", () => {
    const v = heroVoice(heroVoiceStart(DEC, "785,65"), shown(DEC, "770,00"));
    expect(v.said).toBe("");
  });
});
