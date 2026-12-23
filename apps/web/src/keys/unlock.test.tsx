import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: () => {}, refresh: () => {}, push: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { FirstSync } = await import("./unlock");
const { RetryRegister } = await import("./gate");

describe("a browser that can't be registered (SY-58)", () => {
  it("says why above _Réessayer_", () => {
    const html = renderToStaticMarkup(
      <RetryRegister
        message="Le serveur ne répond pas. Réessaie dans un moment."
        onRetry={() => {}}
      />,
    );
    expect(html).toMatch(/role="alert"[^>]*>Le serveur ne répond pas\./);
    expect(html.indexOf("Le serveur")).toBeLessThan(
      html.indexOf(">Réessayer<"),
    );
  });
});

describe("FirstSync (pairing.md § Added: first sync)", () => {
  it("a determinate bar with the percentage: Récupération de tes données… 42 %", () => {
    const html = renderToStaticMarkup(<FirstSync progress={0.429} />);
    expect(html).toContain("Récupération de tes données…");
    expect(html).toContain("42 %");
    expect(html).toMatch(/role="progressbar"[^>]*aria-valuenow="42"/);
    expect(html).toContain("translate:-58%");
    expect(html).not.toContain("animate-pulse");
  });

  it("before the relay says how much there is: 0 %", () => {
    const html = renderToStaticMarkup(<FirstSync progress={null} />);
    expect(html).toContain("0 %");
    expect(html).toMatch(/aria-valuenow="0"/);
  });
});
