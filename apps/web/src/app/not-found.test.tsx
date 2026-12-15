// The page that doesn't exist draws 07-iconography's icon for it (owner
// round 4): it showed `search` while the served font had no `search_off`.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import NotFound from "./not-found";

vi.mock("@/app/at-request-time", () => ({ RequestTimeHole: () => null }));

it("draws search_off above its sentence", () => {
  const html = renderToStaticMarkup(<NotFound />);
  expect(html).toContain("Cette page n’existe pas.");
  expect(html).toMatch(/>search_off</);
});
