import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RequestTimeHole } from "@/app/at-request-time";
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

  it("opens with what the page is for, not the dialog's sentence (nothing is scheduled yet)", () => {
    const intro = text.slice(
      text.indexOf("Supprimer ton compte"),
      text.indexOf("Comment faire"),
    );
    expect(intro).toContain(
      "Tu peux supprimer ton compte Pocket à tout moment, sur le web ou dans l’appli Android.",
    );
    expect(intro).not.toContain("seront supprimés");
  });

  it("says what goes, when, and how to cancel (09-content § Public pages)", () => {
    expect(text).toContain(
      "Ton compte et la copie chiffrée de ton budget sont supprimés 30 jours après ta demande. Te reconnecter avant annule la demande.",
    );
    expect(text).toContain("14 jours");
  });

  it("links to sign-in (then Réglages) and to the privacy page", () => {
    expect(html).toContain('href="/connexion?next=%2Fsettings"');
    expect(html).toContain('href="/confidentialite"');
  });
});

/** Whether a React element tree holds an element of `type`. */
function holds(node: unknown, type: unknown): boolean {
  if (Array.isArray(node)) return node.some((n) => holds(n, type));
  if (!node || typeof node !== "object" || !("props" in node)) return false;
  const el = node as { type: unknown; props: { children?: unknown } };
  return el.type === type || holds(el.props.children, type);
}

describe("/compte/supprimer under the CSP (ledger S5)", () => {
  it("holds its own request-time hole, so its scripts carry the request's nonce", () => {
    expect(holds(DeleteAccountPage(), RequestTimeHole)).toBe(true);
  });
});
