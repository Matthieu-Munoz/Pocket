import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AccountsSkeleton } from "./accounts-skeleton";

vi.mock("next/navigation", () => ({ usePathname: () => "/accounts" }));
it("loads without animated decoration, dots, or an actionable empty list", () => {
  const html = renderToStaticMarkup(<AccountsSkeleton />);
  expect(html).toContain("obj-pocket");
  expect(html).toContain('role="status"');
  expect(html.match(/data-pot-block/g)).toHaveLength(3);
  expect(html.match(/data-bar-block/g)).toHaveLength(2);
  expect(html).not.toMatch(/animate-|obj-dot|<button/);
  expect(html).toContain("Chargement…");
});
