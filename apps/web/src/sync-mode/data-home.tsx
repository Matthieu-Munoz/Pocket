"use client";
// _Tes données sont sur un autre appareil_ (docs/design/screens/sync.md §
// The data-home screen; design §8.4): a calm full screen in place of the app,
// never over figures. The pocket shape with a phone, what happened, the one
// thing to do (_J’ai activé la synchronisation_, which asks the server
// again), and the web's way out: _Installer l’app Android_, _Se déconnecter_
// (Réglages' own dialog, `SignOutDialog`: it counts the unsent changes, asks
// SUPPRIMER and offers the plain export when some would go, and deletes this
// browser's copy and its key; design §8.5).
//
// A browser that still had changes the relay never took when sync went off
// (design §8.3) shows them first in a card: their plain export, or deleting
// them, only with SUPPRIMER typed (Review Focus 4). Deleting them deletes
// this browser's copy: with sync off a browser can't keep the budget.
import { type MeResponse, seenMeta } from "@pocket/shared";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiErrorMessage } from "@/lib/api";
import { useOptionalStore } from "@/local";
import { useLocalWipe, useToday } from "@/local/react";
import { SignOutDialog } from "@/ui/settings/account-section";
import { Button, buttonClasses } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { PocketShape } from "@/ui/system/pocket-shape";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { downloadPlainExport } from "./export-plain";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  deleteConfirmed,
  stillOff,
  unsentCard,
  unsentDeleteTitle,
} from "./logic";

export function DataHomeScreen({
  me,
  recheck,
}: {
  me: MeResponse;
  recheck: () => Promise<MeResponse>;
}) {
  const snackbar = useSnackbar();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const layer = useAlone();
  const home = me.pocket.homeDevice;
  const label = home?.label ?? "";
  const seen = home ? seenMeta(home.lastSeenAt, today).spoken : "";

  const again = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await recheck();
      // Still off: say so, and nothing else moves. On: the gate lets the
      // app through, and the keys' lock goes on to pairing.
      if (next.pocket.syncMode === "local") {
        snackbar.show(stillOff(next.pocket.homeDevice?.label ?? label));
      }
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      ref={layer}
      className="fixed inset-0 z-40 overflow-y-auto bg-surface text-on-surface"
    >
      <header className="flex items-center justify-between px-6 py-4">
        <span className="flex items-center gap-2">
          <PocketGlyph tone="primary" className="h-6 w-auto" />
          <Wordmark tone="primary" className="h-6" />
        </span>
        <Button
          variant="text"
          icon="logout"
          aria-haspopup="dialog"
          onClick={() => setSigningOut(true)}
        >
          {C.signOut}
        </Button>
        <SignOutDialog
          open={signingOut}
          everywhere={false}
          onClose={() => setSigningOut(false)}
        />
      </header>
      <main className="mx-auto flex max-w-120 flex-col items-stretch gap-6 px-6 pt-6 pb-12">
        <PocketShape tone="object" className="mx-auto h-28 w-32">
          <div className="grid h-full place-items-center pb-4 text-on-surface">
            <Icon name="smartphone" size={40} />
          </div>
        </PocketShape>
        <div className="flex flex-col gap-3">
          <h1 className="text-headline-small">{C.dataHomeTitle}</h1>
          <p className="text-body-large text-on-surface-variant">
            {dataHomeBody(label, seen)}
          </p>
        </div>
        <UnsentChanges label={label} today={today} />
        <p className="flex items-start gap-3 rounded-large bg-surface-container-low p-4 text-body-medium text-on-surface">
          <Icon name="settings" className="mt-0.5 text-on-surface-variant" />
          <span>
            {C.howToBefore}
            <span className="rounded-small bg-highlight px-1 font-semibold text-on-surface">
              {C.howToPath}
            </span>
            {C.howToAfter}
          </span>
        </p>
        <div className="flex flex-col items-stretch gap-2">
          <Button
            variant="primary"
            fullWidth
            loading={busy}
            onClick={() => void again()}
          >
            {C.turnedOn}
          </Button>
          <a
            href="/pocket.apk"
            download
            className={buttonClasses({
              variant: "text",
              fullWidth: true,
            })}
          >
            <Icon name="install_mobile" size={20} />
            {C.installApp}
          </a>
        </div>
      </main>
    </div>,
    document.body,
  );
}

/**
 * Everything else on the page out of reach while the screen shows (no
 * sidebar, nothing behind it to tab to or read): `inert` and hidden from
 * assistive tech, given back when it goes.
 */
function useAlone() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const own = layer.current;
    if (!own) return;
    const others = [...document.body.children].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.contains(own) &&
        !el.hasAttribute("inert"),
    );
    for (const el of others) {
      el.setAttribute("inert", "");
      el.setAttribute("aria-hidden", "true");
    }
    return () => {
      for (const el of others) {
        el.removeAttribute("inert");
        el.removeAttribute("aria-hidden");
      }
    };
  }, []);
  return layer;
}

/**
 * The changes this browser couldn't send (design §8.3): their plain export,
 * or deleting them with SUPPRIMER typed. None: nothing.
 */
function UnsentChanges({
  label,
  today,
}: {
  label: string;
  today: ReturnType<typeof useToday>;
}) {
  const store = useOptionalStore();
  const wipe = useLocalWipe();
  const snackbar = useSnackbar();
  const fieldId = useId();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const unsent = store?.phase === "ready" ? (store.sync?.unsent ?? 0) : 0;
  if (unsent === 0 || !store?.state) return null;
  const state = store.state;

  const exportThem = () => {
    try {
      downloadPlainExport(state, today);
      snackbar.show(C.exportReady);
    } catch {
      snackbar.show(C.exportFailed);
    }
  };
  const remove = async () => {
    if (!deleteConfirmed(typed) || busy) return;
    setBusy(true);
    try {
      await wipe();
    } finally {
      // The browser's copy is gone: the screen opens again without it.
      window.location.reload();
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-large border border-outline-variant p-4">
      <p className="flex items-start gap-3 text-body-medium text-on-surface">
        <Icon name="sync_problem" className="mt-0.5 text-error" />
        <span>{unsentCard(unsent, label)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="tonal" icon="download" onClick={exportThem}>
          {C.exportChanges}
        </Button>
        <Button
          variant="text"
          destructive
          aria-haspopup="dialog"
          onClick={() => {
            setTyped("");
            setAsking(true);
          }}
        >
          {C.deleteChanges}
        </Button>
      </div>
      <Dialog
        open={asking}
        alert
        onClose={() => {
          if (!busy) setAsking(false);
        }}
        title={unsentDeleteTitle(unsent)}
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              {C.cancel}
            </Button>
            <Button
              variant="text"
              destructive
              type="submit"
              form={fieldId}
              disabled={!deleteConfirmed(typed)}
              loading={busy}
            >
              {C.remove}
            </Button>
          </>
        }
      >
        <p>{C.deleteChangesBody}</p>
        <form
          id={fieldId}
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void remove();
          }}
        >
          <TextField
            label={C.typeToConfirm}
            name="confirm"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            value={typed}
            readOnly={busy}
            onChange={(event) => setTyped(event.target.value)}
          />
        </form>
      </Dialog>
    </section>
  );
}
