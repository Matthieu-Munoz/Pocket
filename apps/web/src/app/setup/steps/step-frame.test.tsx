import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { pressContinue, StepButtons, useSetupNav } from "./step-frame";

vi.mock("@/ui/pocket/use-online", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => true,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const noop = () => {};

describe("StepButtons (onboarding design § Setup)", () => {
  it("one button at the window's bottom, above the keyboard; back and leaving are in the bar", () => {
    const html = renderToStaticMarkup(
      <StepButtons busy={false} onContinue={noop} />,
    );
    expect(html).toContain("data-pinned");
    expect(html).toContain("sticky");
    expect(html).toContain("bottom-[var(--keyboard-inset,0px)]");
    expect(html).toContain("bg-(--setup-page)");
    expect(html).toContain(">Continuer<");
    expect(html).not.toContain("Retour");
    expect(html).not.toContain("Passer");
    expect(html).not.toContain("border-t");
  });

  it("the pinned figure comes first, under a hairline", () => {
    const html = renderToStaticMarkup(
      <StepButtons
        busy={false}
        onContinue={noop}
        before={<p>Marge prévue pour un mois</p>}
      />,
    );
    expect(html).toContain("border-rule");
    expect(html.indexOf("Marge prévue")).toBeLessThan(
      html.indexOf("Continuer"),
    );
  });
});

// SY-38: patterns § The save button.
it("Continuer stays enabled with something missing, and doesn't go on", () => {
  const html = renderToStaticMarkup(
    <StepButtons busy={false} missing="Ajouter un compte" onContinue={noop} />,
  );
  expect(html).not.toContain('disabled=""');
  // Said on a press, not before.
  expect(html).not.toContain("Ajouter un compte");
  const go = vi.fn();
  const tell = vi.fn();
  pressContinue("Ajouter un compte", go, tell);
  expect(go).not.toHaveBeenCalled();
  expect(tell).toHaveBeenCalledWith(true);
  pressContinue(null, go, tell);
  expect(go).toHaveBeenCalledOnce();
});

vi.mock("@/ui/plan/local-data", () => ({ useRun: () => vi.fn() }));

let nav!: ReturnType<typeof useSetupNav>;
function Frame() {
  nav = useSetupNav("already");
  return null;
}

it("Commencer and Réessayer share one in-flight save, releasing after failure", async () => {
  renderToStaticMarkup(<Frame />);
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(true);
  await nav.advance(save);
  nav.errorBox.props.onRetry();
  await nav.advance(save);
  expect(save).toHaveBeenCalledTimes(2);
});
