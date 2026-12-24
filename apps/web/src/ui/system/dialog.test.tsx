import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  BUTTON_ROWS,
  backClosesModal,
  closedBy,
  closeTopModal,
  Dialog,
  keyboardInset,
  listenForClose,
  showWhileOpen,
} from "./dialog";

const noop = () => {};

describe("closedBy: a late close event (G-29)", () => {
  const event = (open: boolean) =>
    ({ currentTarget: { open } }) as Parameters<ReturnType<typeof closedBy>>[0];

  it("says the dialog closed", () => {
    const onClose = vi.fn();
    closedBy(onClose)(event(false));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leaves a dialog opened again before the event arrived open", () => {
    const onClose = vi.fn();
    closedBy(onClose)(event(true));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Dialog without a footer (every dialog before the audit round)", () => {
  it("keeps the title, body and end-aligned buttons, the buttons under the part that scrolls", () => {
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
    expect(html).toContain(
      '<div data-actions="" class="mt-5 flex shrink-0 flex-wrap justify-end gap-2 px-(--dialog-inline) pb-6"><button type="button">Annuler</button></div>',
    );
    expect(html).not.toContain("data-footer");
  });

  // system-components § Dialogs: the title stays pinned (Phase 7, audit
  // question 5): only the content under it scrolls.
  it("pins the title above the part that scrolls", () => {
    const html = renderToStaticMarkup(
      <Dialog open={false} onClose={noop} title="Nouvelle ligne" form>
        <form id="f">champs</form>
      </Dialog>,
    );
    expect(html).toMatch(
      /<h1 [^>]*class="[^"]*\bshrink-0\b[^"]*">Nouvelle ligne<\/h1><div data-scroller="" class="[^"]*\boverflow-y-auto\b[^"]*"><div id="[^"]+" class="text-body-medium text-on-surface-variant [^"]*"><form id="f">/,
    );
    const dialogClass = /<dialog[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(dialogClass.split(" ")).toContain("open:flex");
    expect(dialogClass).toContain("max-h-[calc(100dvh-2rem)]");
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

  it("scrolls the form, not the title nor the footer (audit question 5)", () => {
    expect(html).toMatch(
      /<h1[^>]*>Paiement en plusieurs fois<\/h1><div data-scroller="" class="[^"]*\boverflow-y-auto\b[^"]*"><div id="[^"]+" class="text-body-medium text-on-surface-variant [^"]*"><form id="f">/,
    );
  });

  it("pins the strip then the buttons below the scrolling part", () => {
    expect(html).toMatch(
      /<div data-footer="" class="[^"]*"><p>4 paiements de 300 €<\/p><div data-actions="" class="mt-2 flex flex-wrap justify-end gap-2"><button type="button">Annuler<\/button><button type="submit" form="f">Enregistrer<\/button><\/div><\/div><\/dialog>$/,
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

describe("a hosted line editor's tray (setup's step 5)", () => {
  // Plan's tray (`.obj-tray`) stops sticking in a window under 28rem high,
  // where Plan's own page scrolls; in the dialog its _Ajouter au plan_ must
  // stay in view at 195 × 422 and 844 × 390 (dialogs.spec, setup-line).
  const html = renderToStaticMarkup(
    <Dialog open onClose={noop} title="Nouvelle ligne" form>
      <div className="obj-tray">
        <button type="submit" form="f">
          Ajouter au plan
        </button>
      </div>
    </Dialog>,
  );
  it("pins the tray at the bottom of what scrolls, at every height", () => {
    expect(html).toContain("[&amp;_.obj-tray]:sticky");
    expect(html).toContain("[&amp;_.obj-tray]:bottom-0");
  });
  it("counts it among the button rows that leave the fields their room", () => {
    expect(BUTTON_ROWS.split(", ")).toContain(".obj-tray");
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

/** A `<dialog>` as far as `useModalDialog` uses it: `close` fires a task after `close()`. */
class FakeDialog extends EventTarget {
  open = false;
  isConnected = true;
  ownerDocument = Object.assign(new EventTarget(), {
    activeElement: null as unknown as Element | null,
    querySelectorAll: () => [] as unknown as NodeListOf<Element>,
  });
  controls: { focus: () => void }[] = [];
  /** The one marked `autofocus`. */
  chosen: { focus: () => void }[] = [];
  /** Its styles are up to date: until then no control takes the focus. */
  measured = false;
  getBoundingClientRect() {
    this.measured = true;
    return {} as DOMRect;
  }
  querySelectorAll(selector: string) {
    const found = selector === "[autofocus]" ? this.chosen : this.controls;
    return found as unknown as NodeListOf<Element>;
  }
  showModal() {
    this.open = true;
  }
  close() {
    if (!this.open) return;
    this.open = false;
    setTimeout(() => this.dispatchEvent(new Event("close")));
  }
  contains() {
    return false;
  }
}

it("keeps a busy modal open across a cancel, scrim or Escape outside, then allows dismissal", () => {
  const dialog = new FakeDialog();
  dialog.ownerDocument.querySelectorAll = () =>
    [dialog] as unknown as NodeListOf<Element>;
  const latest = { current: { onClose: noop, dismissible: true } };
  const dispose = showWhileOpen(dialog, { latest, scrimCloses: true });
  latest.current.dismissible = false;
  expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(
    false,
  );
  dialog.dispatchEvent(new Event("click"));
  const escapeKey = () =>
    Object.assign(new Event("keydown", { cancelable: true }), {
      key: "Escape",
    });
  dialog.ownerDocument.dispatchEvent(escapeKey());
  expect(dialog.open).toBe(true);
  latest.current.dismissible = true;
  expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(
    true,
  );
  dialog.ownerDocument.dispatchEvent(escapeKey());
  expect(dialog.open).toBe(false);
  dispose();
});

describe("the focus as it opens", () => {
  /** Opens it where the browser left the focus; what is focused then. */
  function opened(left: "dialog" | "amount", controls = ["off", "amount"]) {
    const dialog = new FakeDialog();
    const page = dialog.ownerDocument;
    // `off`: it can't take the focus (disabled, or not drawn).
    const named = controls.map((name) => {
      const control = {
        name,
        focus: () => {
          if (name !== "off" && dialog.measured)
            page.activeElement = control as unknown as Element;
        },
      };
      return control;
    });
    dialog.controls = named;
    dialog.chosen = named.filter((c) => c.name === "chosen");
    dialog.showModal = () => {
      dialog.open = true;
      page.activeElement = (left === "dialog"
        ? dialog
        : { name: left }) as unknown as Element;
    };
    let told: unknown;
    const latest = {
      current: {
        onClose: noop,
        onOpen: () => {
          told = page.activeElement;
        },
      },
    };
    showWhileOpen(dialog, { latest, scrimCloses: false })();
    return told === dialog ? "dialog" : (told as { name: string }).name;
  }

  it("left on the dialog itself (Safari, while the page moves), goes to its first control, before onOpen", () => {
    expect(opened("dialog")).toBe("amount");
    expect(opened("dialog", ["off"])).toBe("dialog");
  });

  it("left there, goes to the one it opens on before the first", () => {
    expect(opened("dialog", ["amount", "chosen"])).toBe("chosen");
  });

  it("already on a control, stays there", () => {
    expect(opened("amount", ["first", "amount"])).toBe("amount");
  });
});

describe("the browser's Back with a dialog open (WB-30)", () => {
  const show = (
    dialog: FakeDialog,
    { dismissible = true, asks = false, backLeaves = false } = {},
  ) =>
    showWhileOpen(dialog, {
      latest: { current: { onClose: noop, dismissible, asks } },
      scrimCloses: true,
      backLeaves,
    });

  it("closes the one on top, then the one under it, then nothing", () => {
    const [under, top] = [new FakeDialog(), new FakeDialog()];
    expect(backClosesModal()).toBe(false);
    const disposers = [show(under), show(top)];
    expect(backClosesModal()).toBe(true);
    closeTopModal();
    expect([under.open, top.open]).toEqual([true, false]);
    // Its owner hasn't heard yet: the next Back is for the other one.
    closeTopModal();
    expect(under.open).toBe(false);
    expect(backClosesModal()).toBe(false);
    for (const dispose of disposers) dispose();
    expect(backClosesModal()).toBe(false);
  });

  it("asks, as Escape does: one that asks about its text stays", () => {
    const typed = new FakeDialog();
    const dispose = show(typed, { dismissible: false, asks: true });
    expect(backClosesModal()).toBe(true);
    closeTopModal();
    expect(typed.open).toBe(true);
    dispose();
  });

  it("one that waits for the network holds nothing: Back leaves the page", () => {
    const dispose = show(new FakeDialog(), { dismissible: false });
    expect(backClosesModal()).toBe(false);
    dispose();
  });

  it("Add is a page of its own: Back leaves it, but closes what is over it", () => {
    const [add, date] = [new FakeDialog(), new FakeDialog()];
    const leaveAdd = show(add, { backLeaves: true });
    expect(backClosesModal()).toBe(false);
    const leaveDate = show(date);
    expect(backClosesModal()).toBe(true);
    leaveDate();
    expect(backClosesModal()).toBe(false);
    leaveAdd();
  });
});

const nextTask = () => new Promise((done) => setTimeout(done));

describe("useModalDialog's lifecycle on a screen Next keeps mounted and hidden", () => {
  /** The hook's two effects, as React runs them, around an owner's `open`. */
  function owner() {
    const dialog = new FakeDialog();
    const state = { open: true, closes: 0 };
    const latest = {
      current: {
        onClose: () => {
          state.open = false;
          state.closes += 1;
        },
      },
    };
    let cleanups: (() => void)[] = [];
    const mount = () => {
      cleanups = [listenForClose(dialog, latest)];
      if (state.open)
        cleanups.push(showWhileOpen(dialog, { latest, scrimCloses: false }));
    };
    const hide = () => {
      for (const cleanup of cleanups) cleanup();
      cleanups = [];
    };
    return { dialog, state, mount, hide };
  }

  it("hidden then shown again: the dialog stays closed and the owner was told", async () => {
    const { dialog, state, mount, hide } = owner();
    mount();
    expect(dialog.open).toBe(true);
    hide();
    expect(dialog.open).toBe(false);
    await nextTask();
    expect(state).toEqual({ open: false, closes: 1 });
    mount();
    expect(dialog.open).toBe(false);
  });

  it("shown again, a later close tells the owner once", async () => {
    const { dialog, state, mount, hide } = owner();
    mount();
    hide();
    await nextTask();
    mount();
    state.open = true;
    mount();
    dialog.close();
    await nextTask();
    expect(state.closes).toBe(2);
  });

  it("a dialog taken out of the page tells no one", async () => {
    const { dialog, state, mount, hide } = owner();
    mount();
    dialog.isConnected = false;
    hide();
    await nextTask();
    expect(state.closes).toBe(0);
  });
});
