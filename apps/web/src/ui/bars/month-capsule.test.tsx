import type { MonthKey } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MonthCapsule, monthKeyClasses } from "./month-capsule";

const m = (s: string) => s as MonthKey;

/** Each key's opening tag, in order. */
const keys = (html: string) => html.match(/<(button|a) [^>]*>/g) ?? [];

// Round 2, item 8 (option A, two keys): the month arrows are Pocket's own
// keys, on the keypad's press base.
describe("MonthCapsule (round 2 § Item 8, two keys)", () => {
  const atEnd = renderToStaticMarkup(
    <MonthCapsule prev={m("2026-11")} next={null} onChange={() => {}} />,
  );

  it("is two separate keys 6px apart: no pill, border or divider", () => {
    expect(atEnd).toMatch(/^<div class="[^"]*flex[^"]*gap-1\.5/);
    expect(keys(atEnd)).toHaveLength(2);
    expect(atEnd).not.toContain("h-month-capsule ");
    expect(atEnd).not.toContain("border-outline-variant");
    expect(atEnd).not.toContain("bg-object");
    expect(atEnd).not.toContain("w-px");
  });

  it("draws each key 44×38 on pocket.field, corner.medium, with a 24px onSurface chevron", () => {
    for (const key of keys(atEnd)) {
      expect(key).toContain(
        "w-month-capsule-button-width h-month-capsule-button-height",
      );
      expect(key).toContain("rounded-medium");
    }
    expect(keys(atEnd)[0]).toContain("bg-field text-on-surface");
    expect(atEnd).toContain(">chevron_left<");
    expect(atEnd).toContain(">chevron_right<");
  });

  // Found on the emulator: in dark, the compact header content scrolls under
  // is surfaceContainer, which is also pocket.field, so the faces vanished.
  it("lifts an enabled face to pocket.fieldRaised under a scrolled compact header", () => {
    const [prev, next] = keys(atEnd);
    expect(prev).toContain("max-medium:group-data-scrolled/mh:bg-field-raised");
    expect(next).not.toContain("bg-field-raised");
  });

  it("sits an enabled key on the keypad's base (press variant key)", () => {
    const prev = keys(atEnd)[0] ?? "";
    expect(prev).toMatch(/\bpress press-base-key press-animate\b/);
    expect(prev).toContain('aria-label="Mois précédent"');
  });

  it("draws a disabled key flat: no base, onSurface 6 %, chevron 38 %, the base's room kept", () => {
    const next = keys(atEnd)[1] ?? "";
    expect(next).toMatch(/disabled=""/);
    expect(next).toContain('aria-label="Mois suivant"');
    expect(next).not.toMatch(/[" ]press[" ]/);
    expect(next).not.toContain("press-base-key");
    expect(next).toContain("bg-on-surface/6 text-on-surface/38");
    expect(next).not.toContain("bg-field");
    // 38px and 3px of room: the row stays 41px, nothing moves.
    expect(next).toContain("mb-press-depth");
  });

  it("links to the other months when given hrefFor, buttons otherwise", () => {
    const links = renderToStaticMarkup(
      <MonthCapsule
        prev={m("2026-11")}
        next={m("2027-01")}
        hrefFor={(month) => `/?month=${month}`}
      />,
    );
    const [prev, next] = keys(links);
    expect(prev).toMatch(/^<a [^>]*href="\/\?month=2026-11"/);
    expect(next).toMatch(/^<a [^>]*href="\/\?month=2027-01"/);
    expect(next).toMatch(/\bpress press-base-key\b/);
    const buttons = renderToStaticMarkup(
      <MonthCapsule
        prev={m("2026-11")}
        next={m("2027-01")}
        onChange={() => {}}
      />,
    );
    expect(keys(buttons).every((key) => key.startsWith("<button "))).toBe(true);
  });

  it("disables both ends of a one-month range, still 41px tall", () => {
    const html = renderToStaticMarkup(
      <MonthCapsule prev={null} next={null} onChange={() => {}} />,
    );
    for (const key of keys(html)) {
      expect(key).toMatch(/disabled=""/);
      expect(key).toContain("mb-press-depth");
    }
  });
});

describe("monthKeyClasses", () => {
  it("holds the key down while Enter is down (press-down)", () => {
    expect(monthKeyClasses({ disabled: false, pressed: true })).toMatch(
      /\bpress-down\b/,
    );
    expect(monthKeyClasses({ disabled: false, pressed: false })).not.toMatch(
      /\bpress-down\b/,
    );
  });

  it("gives a flat key its own 48px touch target; a key on its base has it from press", () => {
    expect(monthKeyClasses({ disabled: true, pressed: false })).toContain(
      "touch-target",
    );
    expect(monthKeyClasses({ disabled: false, pressed: false })).not.toContain(
      "touch-target",
    );
  });

  it("keeps the hover state layer (8 %) and the tooltip trigger", () => {
    const classes = monthKeyClasses({ disabled: false, pressed: false });
    expect(classes).toContain("state-layer");
    expect(classes).toContain("group/tooltip");
  });
});
