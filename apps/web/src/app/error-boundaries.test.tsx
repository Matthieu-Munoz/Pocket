// Every error boundary renders one ServerErrorPage with the shared failure
// copy (AUDIT RC21: WX16, RW15). A render or store failure isn't the
// server's fault, so it says _Cette page n’a pas pu s’afficher. Réessaie._;
// _Le serveur ne répond pas…_ only when a request reached no server.
import { ApiError, FAILURE_COPY } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AppError from "./(app)/error";
import RootError from "./error";
import GlobalError from "./global-error";
import SetupError from "./setup/error";

// next/font runs only in Next's compiler.
vi.mock("./fonts", () => ({ FONT_VARIABLES: "fonts" }));

const retry = () => {};
const render = (Boundary: typeof RootError, error: Error = new Error("boom")) =>
  renderToStaticMarkup(
    <Boundary error={error as Error & { digest?: string }} retry={retry} />,
  );

const boundaries = [
  ["the root (public pages)", RootError],
  ["the app", AppError],
  ["setup", SetupError],
  ["the root layout", GlobalError],
] as const;

describe("error boundaries", () => {
  for (const [name, Boundary] of boundaries) {
    it(`${name}: the neutral sentence and Réessayer for a render failure`, () => {
      const html = render(Boundary);
      expect(html).toContain(FAILURE_COPY.sentence);
      expect(html).not.toContain(FAILURE_COPY.server);
      expect(html).toMatch(/<button[^>]*>.*Réessayer/);
      expect(html).not.toContain("cloud_off");
    });

    it(`${name}: the server's sentence only when no server answered`, () => {
      const html = render(Boundary, new ApiError(0, "network", "x"));
      expect(html).toContain(FAILURE_COPY.server);
      expect(html).toContain("cloud_off");
    });
  }

  it("the root layout's boundary draws its own French document", () => {
    const html = render(GlobalError);
    expect(html).toMatch(/^<html lang="fr"/);
    expect(html).toContain("<title>Pocket</title>");
  });

  it("only the root's boundaries are the page's main landmark", () => {
    expect(render(RootError)).toContain("<main");
    expect(render(GlobalError)).toContain("<main");
    // Inside the app's and setup's own <main>.
    expect(render(AppError)).not.toContain("<main");
    expect(render(SetupError)).not.toContain("<main");
  });
});
