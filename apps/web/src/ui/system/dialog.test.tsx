import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog, keyboardInset } from "./dialog";

const noop = () => {};

describe("Dialog without a footer (every dialog before the audit round)", () => {
  it("keeps the title, body and end-aligned buttons in one padded block", () => {
    const html = renderToStaticMarkup(
      <Dialog
        open={false}
        onClose={noop}
        title="Supprimer ce compte ?"
        alert
        actions={<button type="button">Annuler</button>}
      >
        Son historique sera effacé.
      </Dialog>,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toMatch(/class="pocket-dialog [^"]*\bp-6\b/);
    expect(html).toContain(
      '<div class="mt-6 flex flex-wrap justify-end gap-2"><button type="button">Annuler</button></div>',
    );
    expect(html).not.toContain("data-footer");
  });
});

describe("Dialog's pinned footer (form dialogs: Result strip above the buttons)", () => {
  const html = renderToStaticMarkup(
    <Dialog
      open={false}
      onClose={noop}
      title="Paiement en plusieurs fois"
      form
      footer={<p>4 paiements de 300 €</p>}
      actions={
        <>
          <button type="button">Annuler</button>
          <button type="submit" form="f">
            Enregistrer
          </button>
        </>
      }
    >
      <form id="f">champs</form>
    </Dialog>,
  );

  it("scrolls the title and the form, not the footer", () => {
    expect(html).toMatch(
      /<div class="[^"]*\boverflow-y-auto\b[^"]*"><h1[^>]*>Paiement en plusieurs fois<\/h1><div id="[^"]+" class="text-body-medium text-on-surface-variant"><form id="f">/,
    );
  });

  it("pins the strip then the buttons below the scrolling part", () => {
    expect(html).toMatch(
      /<div data-footer="" class="[^"]*"><p>4 paiements de 300 €<\/p><div class="mt-2 flex flex-wrap justify-end gap-2"><button type="button">Annuler<\/button><button type="submit" form="f">Enregistrer<\/button><\/div><\/div><\/dialog>$/,
    );
  });

  it("lays out as a column only while open (a closed dialog stays hidden)", () => {
    const dialogClass = /<dialog[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(dialogClass.split(" ")).toContain("open:flex");
    expect(dialogClass.split(" ")).not.toContain("flex");
    expect(dialogClass).toContain("bg-object");
  });

  it("fits above the on-screen keyboard (stays within the visible part)", () => {
    const dialogClass = /<dialog[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(dialogClass).toContain("bottom-[var(--keyboard-inset,0px)]");
    expect(dialogClass).toContain(
      "max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)]",
    );
  });
});

describe("keyboardInset", () => {
  it("is the height the on-screen keyboard covers at the bottom of the window", () => {
    expect(keyboardInset(844, { height: 844, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(844, { height: 508, offsetTop: 0 })).toBe(336);
    // Scrolled visual viewport: what's below it is covered.
    expect(keyboardInset(844, { height: 508, offsetTop: 40 })).toBe(296);
    // Pinch-zoomed past the bottom: never negative.
    expect(keyboardInset(844, { height: 400, offsetTop: 500 })).toBe(0);
    expect(keyboardInset(844, { height: 507.6, offsetTop: 0 })).toBe(336);
  });
});
