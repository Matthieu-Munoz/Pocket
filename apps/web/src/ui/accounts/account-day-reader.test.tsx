import { readFileSync } from "node:fs";
import { type ComptesView, comptesRead } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AccountDayReader } from "./account-day-reader";
import {
  type DayInput,
  dayDrawing,
  dayKey,
  dayPointer,
} from "./account-day-reader-logic";
import { accountHref } from "./accounts-view";

const view = comptesRead(stateFromWorld(W), W.today);
function fixture(v: ComptesView) {
  if (!v.line || !v.everyday.lead) throw Error("missing lead");
  return { line: v.line, lead: v.everyday.lead };
}
const { line, lead } = fixture(view);
const { todayIndex: now } = line;
const drawing = dayDrawing(line);
const rect = { width: 716, height: 116, left: 7, top: 4 };

it("keeps the name link separate from a single native adjustable day control", () => {
  const html = renderToStaticMarkup(
    <AccountDayReader lead={lead} line={line} focusNext={createRef()} />,
  );
  expect(html.indexOf(`href="${accountHref(lead.id)}"`)).toBeGreaterThan(-1);
  expect(html.match(/type="range"/g)).toHaveLength(1);
  expect(html).toContain(`<span class="sr-only">${lead.spoken}</span>`);
  expect(html).toContain(`aria-label="${line.label}"`);
  expect(html).toContain(`aria-valuetext="${line.readings[now]?.spoken}"`);
  expect(html).toContain(`max="${line.points.length - 1}"`);
  expect(html).toContain('viewBox="0 0 358 116"');
  expect(html).toContain('stroke-dasharray="1 5"');
  expect(html).toContain(line.axis.planned);
  expect(html.indexOf("</a>")).toBeLessThan(html.indexOf('type="range"'));
});

it("uses the same step to join real to projected balances and draws zero only for negatives", () => {
  expect(drawing.ink).toMatch(/^M0\.0 /);
  expect(drawing.planned).toMatch(/^M/);
  expect(drawing.zero).toBeNull();
  const negative = dayDrawing({
    ...line,
    points: line.points.map((p, i) => (i === now ? { ...p, balance: -1 } : p)),
  });
  expect(negative.zero).toBeGreaterThan(0);
  expect(negative.zero).toBeLessThan(negative.height);
  expect(negative.points[now]?.x).toBe(negative.points[now + 1]?.x);
});

it("opens a new account at 64 high and keeps both balances at the same x even on the last day", () => {
  const last = {
    ...line,
    todayIndex: 0,
    points: line.points.slice(now, now + 2),
    readings: line.readings.slice(now, now + 2),
  };
  const short = dayDrawing(last);
  expect(short.height).toBe(64);
  expect(short.ink).toBe("");
  expect(short.points[0]?.x).toBe(short.points[1]?.x);
  expect(short.planned).toContain("V");
});

it("moves to both points today, by calendar week, to either end, and lets Tab through", () => {
  expect(dayKey(line, null, "ArrowRight")).toBe(now + 1);
  expect(dayKey(line, now + 1, "ArrowDown")).toBe(now);
  expect(dayKey(line, now, "PageUp")).toBe(now + 8);
  expect(dayKey(line, now + 1, "PageDown")).toBe(now - 7);
  expect(dayKey(line, now, "Home")).toBe(0);
  expect(dayKey(line, null, "End")).toBe(line.points.length - 1);
  expect(dayKey(line, now + 1, "Escape")).toBeNull();
  expect(dayKey(line, null, "Tab")).toBeUndefined();
});

function hit(i: number) {
  const point = drawing.points[i];
  if (!point) throw Error("missing point");
  return { x: point.x * 2 + rect.left, y: point.y + rect.top };
}
function event(
  state: DayInput,
  type: "start" | "move" | "end" | "hover" | "cancel" | "leave",
  at = hit(now),
) {
  return dayPointer(state, drawing, rect, type, at.x, at.y);
}
const idle: DayInput = { index: null, gesture: null };
it("keeps both readings selectable when the real and planned dots coincide", () => {
  const first = line.points[now];
  if (!first) throw Error("missing today's reading");
  const flat = dayDrawing({
    ...line,
    points: line.points.map((p, i) =>
      i === now + 1 ? { ...p, balance: first.balance } : p,
    ),
  });
  const pt = flat.points[now];
  if (!pt) throw Error("missing today's dot");
  const at = (offset: number) =>
    dayPointer(
      idle,
      flat,
      rect,
      "hover",
      rect.left + 2 * pt.x + offset,
      rect.top + pt.y,
    );
  expect(at(-1).index).toBe(now);
  expect(at(1).index).toBe(now + 1);
});
it("measures the six pixel threshold in actual pixels, yields vertical scroll, clears a drag and cancels", () => {
  const start = event(idle, "start");
  const { x, y } = hit(now);
  expect(event(start, "move", { x: x + 5, y }).index).toBeNull();
  const drag = event(start, "move", { x: x + 6, y });
  expect(drag.index).not.toBeNull();
  expect(event(drag, "end")).toEqual(idle);
  expect(event(drag, "cancel")).toEqual(idle);
  const scroll = event(start, "move", { x: x + 2, y: y + 6 });
  expect(scroll.gesture?.direction).toBe("scroll");
  expect(event(scroll, "move", hit(0)).index).toBeNull();
  expect(event(scroll, "end")).toEqual(idle);
});
it("taps pin and release, and hover reads the closest of today's two balances until leave", () => {
  const tap = event(event(idle, "start", hit(now + 1)), "end", hit(now + 1));
  expect(tap.index).toBe(now + 1);
  expect(event(event(tap, "start", hit(now + 1)), "end", hit(now + 1))).toEqual(
    idle,
  );
  expect(event(tap, "cancel")).toEqual(idle);
  const hover = event(idle, "hover");
  expect(hover.index).toBe(now);
  expect(event(hover, "hover", hit(now + 1)).index).toBe(now + 1);
  expect(event(hover, "leave")).toEqual(idle);
});
it("keeps movement direct, yields vertical scrolling and uses both height tokens", () => {
  const css = readFileSync(
    new URL("./account-day-reader.module.css", import.meta.url),
    "utf8",
  );
  expect(css).toContain("touch-action: pan-y");
  expect(css).toContain("var(--spacing-account-line)");
  expect(css).toContain("var(--spacing-account-line-short)");
  expect(css).toContain("var(--spacing-line-axis)");
  expect(css).toContain("var(--spacing-line-dot)");
  expect(css).toContain("prefers-contrast: more");
  expect(css).toContain("clamp(var(--marker-edge)");
  expect(css).toContain("forced-colors");
  expect(css).not.toMatch(/transition:|animation:/);
});
