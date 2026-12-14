import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./page";

const text = renderToStaticMarkup(<PrivacyPage />)
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;|&#39;/g, "'")
  .replace(/\s+/g, " ");

describe("/confidentialite (local-first design §9, accounts design § Leaving)", () => {
  it("is titled and says the budget is end-to-end encrypted", () => {
    expect(text).toContain("Confidentialité");
    expect(text).toContain("chiffrée de bout en bout");
    expect(text).toContain("le serveur ne peut pas la lire");
  });

  it("lists what the server keeps (§9.1)", () => {
    for (const fact of [
      "adresse e-mail",
      "ton nom",
      "photo",
      "empreinte",
      "24 heures",
      "clé publique",
      "version de l’app",
      "date d’une demande de suppression",
    ]) {
      expect(text, fact).toContain(fact);
    }
  });

  it("says what it never knows (§9.2) and what still shows (§9.3)", () => {
    expect(text).toContain("Aucun montant");
    expect(text).toContain("mesure d’audience");
    expect(text).toContain("quand tu synchronises");
    expect(text).toContain("Cloudflare");
  });

  it("says where, for how long, and the person's rights", () => {
    expect(text).toContain("OVH, en France");
    expect(text).toContain("30 jours");
    expect(text).toContain("14 jours");
    expect(text).toContain("Exporter");
    expect(text).toContain("Supprimer mon compte");
    expect(text).toContain("CNIL");
  });

  it("links to the deletion page", () => {
    expect(renderToStaticMarkup(<PrivacyPage />)).toContain(
      'href="/compte/supprimer"',
    );
  });
});
