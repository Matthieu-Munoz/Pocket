import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DeleteAccountPage from "./page";

const html = renderToStaticMarkup(<DeleteAccountPage />);
const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("/compte/supprimer (Play's deletion URL; accounts design § Leaving)", () => {
  it("explains the way in: sign in, Réglages, Compte Google, Supprimer mon compte, SUPPRIMER", () => {
    expect(text).toContain("Supprimer ton compte");
    expect(text).toContain("Réglages");
    expect(text).toContain("Compte Google");
    expect(text).toContain("Supprimer mon compte");
    expect(text).toContain("SUPPRIMER");
  });

  it("says what goes, when, and how to cancel (09-content's dialog body)", () => {
    expect(text).toContain(
      "Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler.",
    );
    expect(text).toContain("14 jours");
  });

  it("links to sign-in (then Réglages) and to the privacy page", () => {
    expect(html).toContain('href="/connexion?next=%2Fsettings"');
    expect(html).toContain('href="/confidentialite"');
  });
});
