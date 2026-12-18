import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SetupProgress } from "./setup-progress";

const segments = (html: string) =>
  [...html.matchAll(/<span class="([^"]*)"><\/span>/g)].map((m) => m[1] ?? "");

describe("SetupProgress", () => {
  it("shows done in the brand blue, the current step on the highlighter, the rest to come", () => {
    const s = segments(
      renderToStaticMarkup(<SetupProgress current={3} total={6} />),
    );
    expect(s).toHaveLength(6);
    expect(s[0]).toContain("bg-primary");
    expect(s[2]).toContain("bg-highlight");
    expect(s[5]).toContain("bg-surface-container-high");
    expect(s[5]).not.toContain("border-dashed");
  });

  it("draws a skipped step as a well with a 4/3 dashed pencil outline (foundations-13)", () => {
    const html = renderToStaticMarkup(
      <SetupProgress current={5} total={6} skipped={[3]} />,
    );
    const s = segments(html);
    // Five plain segments and one drawn outline, third in order.
    expect(s).toHaveLength(5);
    expect(s[1]).toContain("bg-primary");
    expect(s[2]).toContain("bg-primary");
    expect(html.indexOf("data-skipped")).toBeGreaterThan(
      html.indexOf(s[1] ?? ""),
    );
    expect(html).toMatch(
      /<rect[^>]*class="fill-surface-container-high stroke-pencil-line"[^>]*stroke-width="1.5"[^>]*stroke-dasharray="4 3"/,
    );
    expect(html).not.toContain("border-dashed");
  });

  it("cross-fades color in place even with reduced motion", () => {
    const s = segments(
      renderToStaticMarkup(<SetupProgress current={2} total={5} />),
    );
    expect(s[0]).not.toContain("motion-safe:");
    expect(s[0]).toContain("transition-colors");
    expect(s[0]).toContain("duration-(--duration-effects-default)");
  });
});
