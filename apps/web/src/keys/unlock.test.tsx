import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: () => {}, refresh: () => {}, push: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { FirstSync } = await import("./unlock");

describe("FirstSync (pairing.md § Added: first sync)", () => {
  it("a determinate bar with the percentage: Récupération de tes données… 42 %", () => {
    const html = renderToStaticMarkup(<FirstSync progress={0.429} />);
    expect(html).toContain("Récupération de tes données…");
    expect(html).toContain("42 %");
    expect(html).toMatch(/role="progressbar"[^>]*aria-valuenow="42"/);
    expect(html).toContain("width:42%");
    expect(html).not.toContain("animate-pulse");
  });

  it("before the relay says how much there is: 0 %", () => {
    const html = renderToStaticMarkup(<FirstSync progress={null} />);
    expect(html).toContain("0 %");
    expect(html).toMatch(/aria-valuenow="0"/);
  });
});
