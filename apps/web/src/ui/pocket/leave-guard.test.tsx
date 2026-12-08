import { NARROW_NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  LEAVE_TITLE,
  LeaveGuardProvider,
  useConfirmLeave,
} from "./leave-guard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }) }));

describe("LeaveGuardProvider (patterns § Leaving unsaved changes)", () => {
  const html = renderToStaticMarkup(
    <LeaveGuardProvider>
      <p>Contenu</p>
    </LeaveGuardProvider>,
  );

  it("asks with the book's dialog: no body, Abandonner and Continuer l’édition", () => {
    expect(LEAVE_TITLE).toBe(`Abandonner les modifications${NARROW_NBSP}?`);
    expect(html).toContain(`>${LEAVE_TITLE}</h1>`);
    expect(html).toContain('role="alertdialog"');
    expect(html).toMatch(/>Abandonner<\/button>/);
    expect(html).toMatch(/<button[^>]*autofocus=""[^>]*>Continuer l’édition</i);
  });

  it("navigates at once outside a provider (nothing can be unsaved)", () => {
    const go = vi.fn();
    renderToStaticMarkup(<ConfirmProbe go={go} />);
    expect(go).toHaveBeenCalledOnce();
  });
});

function ConfirmProbe({ go }: { go: () => void }) {
  useConfirmLeave()(go);
  return null;
}
