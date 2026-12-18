import { NARROW_NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactNote, PrivacyContent, privacyContact } from "./page";

const CONTACT = "vie-privee@example.fr";

const contactEnv = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("@/server/env", () => ({
  env: {
    get POCKET_CONTACT_EMAIL() {
      return contactEnv.value;
    },
  },
}));

const textOf = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ");
const markup = renderToStaticMarkup(
  <PrivacyContent
    contactNote={(spot) => <ContactNote spot={spot} contact={CONTACT} />}
  />,
);
const text = textOf(markup);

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

  it("says turning sync off deletes the server's copy (design §8.3, §16.8: off means gone)", () => {
    expect(text).toContain(
      "La copie chiffrée qui était sur le serveur est alors supprimée.",
    );
  });

  it("links to the deletion page", () => {
    expect(markup).toContain('href="/compte/supprimer"');
  });

  it("gives the address to write to, who runs Pocket and where to send a request (GDPR Art. 13)", () => {
    expect(markup).toContain(`Pour me joindre${NARROW_NBSP}:`);
    expect(text).toContain(`Pour me joindre : ${CONTACT}`);
    expect(text).toContain(
      `Pour exercer ces droits ou pour toute question, écris à ${CONTACT}`,
    );
    expect(markup.split(`href="mailto:${CONTACT}"`).length - 1).toBe(2);
  });

  it("says nothing of a contact without an address", () => {
    const bare = renderToStaticMarkup(
      <PrivacyContent
        contactNote={(spot) => <ContactNote spot={spot} contact={null} />}
      />,
    );
    expect(bare).not.toContain("mailto:");
    expect(bare).not.toContain("Pour me joindre");
  });
});

describe("privacyContact: the address, through the server's env", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    contactEnv.value = null;
  });

  it("reads env.POCKET_CONTACT_EMAIL, not process.env", () => {
    contactEnv.value = CONTACT;
    vi.stubEnv("POCKET_CONTACT_EMAIL", "autre@example.fr");
    expect(privacyContact()).toBe(CONTACT);
    contactEnv.value = null;
    expect(privacyContact()).toBeNull();
  });
});

describe("the reading pages' header (WX17)", () => {
  it("carries the pocket mark with its bar and the wordmark, both in Encre", () => {
    const header = markup.slice(0, markup.indexOf("</header>"));
    expect(header.match(/fill-primary/g)).toHaveLength(2);
    expect(header).toContain("fill-hero-swipe");
  });
});
