import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StepButtons } from "./step-frame";

vi.mock("@/ui/pocket/use-online", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => true,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const noop = () => {};
const outer = (html: string) => /^<div([^>]*)>/.exec(html)?.[1] ?? "";

describe("StepButtons (setup.md § Web layout)", () => {
  it("sits at the bottom of the content, not sticky, by default", () => {
    const html = renderToStaticMarkup(
      <StepButtons step="accounts" busy={null} onContinue={noop} />,
    );
    expect(outer(html)).toBe(' class="mt-10 flex flex-col gap-4"');
    expect(html).toContain(">Continuer<");
  });

  it("pins the strip and the buttons to the window's bottom on steps 5 and 6", () => {
    const html = renderToStaticMarkup(
      <StepButtons
        step="lines"
        busy={null}
        onContinue={noop}
        onSkip={noop}
        pinned
        before={<p>Marge prévue en décembre</p>}
      />,
    );
    const classes = outer(html);
    expect(classes).toContain("sticky");
    expect(classes).toContain("bottom-[var(--keyboard-inset,0px)]");
    expect(classes).toContain("bg-surface");
    expect(classes).toContain("data-pinned");
    // The strip comes first, then the buttons, space.2 below it.
    expect(html).toMatch(
      /<p>Marge prévue en décembre<\/p><div class="mt-2 flex flex-wrap items-center gap-2">/,
    );
  });
});
