import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
}));

const { SignInForm } = await import("./sign-in-form");

function render(
  query: string,
  props: { googleClientId: string | null; devSignIn: boolean },
) {
  search = query;
  return renderToStaticMarkup(<SignInForm {...props} />);
}

const CLIENT = "320705654181-x.apps.googleusercontent.com";

describe("SignInForm (sign-in.md § States)", () => {
  it("shows no note by default, the slot ready as a polite live region, and Google's button", () => {
    const html = render("next=%2Fplan", {
      googleClientId: CLIENT,
      devSignIn: false,
    });
    expect(html).toContain(
      '<div role="status" class="mt-4 w-full empty:mt-0"></div>',
    );
    expect(html).toContain("data-google-button");
    expect(html).not.toContain("E-mail de test");
  });

  it("says the session expired when sent back with expired=1", () => {
    const html = render("next=%2Fplan&expired=1", {
      googleClientId: CLIENT,
      devSignIn: false,
    });
    expect(html).toContain(
      "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
    );
    expect(html).not.toContain("text-error");
  });

  it("draws the note outlined and neutral, never filled (sign-in.md § Web layout)", () => {
    const html = render("expired=1", {
      googleClientId: CLIENT,
      devSignIn: false,
    });
    const note = html.slice(html.indexOf("<p "), html.indexOf("</p>"));
    expect(note).toContain("border-outline-variant");
    expect(note).not.toContain("bg-");
  });

  it("offers the dev sign-in only when the server allows it", () => {
    const html = render("", { googleClientId: CLIENT, devSignIn: true });
    expect(html).toContain("E-mail de test");
    expect(html).toContain("Connexion de test");
  });

  it("says Google doesn't answer when the server has no client id", () => {
    const html = render("", { googleClientId: null, devSignIn: false });
    expect(html).toContain("Google ne répond pas. Réessaie dans un instant.");
    expect(html).not.toContain("data-google-button");
  });
});
