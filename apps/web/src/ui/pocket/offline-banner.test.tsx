// The web's offline banner under local-first: writes stay in this browser
// and go out once back online (09-content § Errors, Offline (web)).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineBanner } from "./offline-banner";

const at = { path: "/plan", segments: ["plan"] };
vi.mock("./use-online", () => ({ useOnline: () => false }));
vi.mock("@/lib/route", () => ({
  usePathname: () => at.path,
  useSelectedLayoutSegments: () => at.segments,
}));
beforeEach(() => {
  at.path = "/plan";
  at.segments = ["plan"];
});

describe("OfflineBanner", () => {
  it("says the changes are kept in this browser and sent later, not lost", () => {
    const html = renderToStaticMarkup(<OfflineBanner />);
    expect(html).toContain(
      "Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard.",
    );
    expect(html).not.toContain("ne sont pas enregistrées");
  });

  it("not on Home, nor on Add opened over it; over another screen, or alone, it shows", () => {
    const shows = (path: string, segments: string[]) => {
      Object.assign(at, { path, segments });
      return renderToStaticMarkup(<OfflineBanner />).includes("<p");
    };
    expect(shows("/", [])).toBe(false);
    expect(shows("/add", [])).toBe(false);
    expect(shows("/add", ["plan"])).toBe(true);
    expect(shows("/add", ["add"])).toBe(true);
  });
});
