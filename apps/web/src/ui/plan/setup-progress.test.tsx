import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SetupProgress } from "./setup-progress";

const segments = (html: string) =>
  [...html.matchAll(/<span class="([^"]*)"><\/span>/g)].map((m) => m[1] ?? "");

describe("SetupProgress", () => {
  it("shows done in ink, the current step on the highlighter, the rest to come", () => {
    const s = segments(
      renderToStaticMarkup(<SetupProgress current={3} total={6} />),
    );
    expect(s).toHaveLength(6);
    expect(s[0]).toContain("bg-ink");
    expect(s[2]).toContain("bg-highlight");
    expect(s[5]).toContain("bg-surface-container-high");
    expect(s[5]).not.toContain("border-dashed");
  });

  it("draws a skipped step as a well with a dashed pencil outline", () => {
    const s = segments(
      renderToStaticMarkup(
        <SetupProgress current={5} total={6} skipped={[3]} />,
      ),
    );
    expect(s[2]).toContain("bg-surface-container-high");
    expect(s[2]).toContain("border-dashed");
    expect(s[2]).toContain("border-pencil-line");
    expect(s[2]).not.toContain("bg-ink");
    expect(s[1]).toContain("bg-ink");
  });
});
