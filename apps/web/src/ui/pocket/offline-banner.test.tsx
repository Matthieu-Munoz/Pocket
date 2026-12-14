// The web's offline banner under local-first: writes stay in this browser
// and go out once back online (09-content § Errors, Offline (web)).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { OfflineBanner } from "./offline-banner";

vi.mock("./use-online", () => ({ useOnline: () => false }));

describe("OfflineBanner", () => {
  it("says the changes are kept in this browser and sent later, not lost", () => {
    const html = renderToStaticMarkup(<OfflineBanner />);
    expect(html).toContain(
      "Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard.",
    );
    expect(html).not.toContain("ne sont pas enregistrées");
  });
});
