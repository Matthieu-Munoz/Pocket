"use client";
// _Tes données sont sur un autre appareil_ (docs/design/screens/sync.md §
// The data-home screen; design §8.4): a calm full screen in place of the app,
// never over figures. The pocket shape with a phone, what happened, the one
// thing to do (_J’ai activé la synchronisation_, which asks the server
// again), and the web's way out: _Installer l’appli Android_, _Se déconnecter_
// (Réglages' own dialog, `SignOutDialog`: it counts the unsent changes, asks
// SUPPRIMER and offers the plain export when some would go, and deletes this
// browser's copy and its key; design §8.5).
//
// A browser that still had changes the relay never took when sync went off
// (design §8.3) shows them first in a card: their plain export (those
// changes only), or deleting them, only with SUPPRIMER typed (Review Focus
// 4). Deleting them deletes this browser's copy: with sync off a browser
// can't keep the budget. Turned off from this browser, the card says only
// what is known: _2 modifications n’ont peut-être pas atteint Pixel 8._
//
// `stopped`: sync is back on, and this browser's copy froze when it went
// off. _La synchronisation est de nouveau activée._, how many
// changes are unsent with their export, and _Ajouter ce navigateur_, which deletes this copy
// (SUPPRIMER typed when changes would go) and goes on to pairing.
import {
  type Id,
  type IsoDate,
  type MeResponse,
  seenMeta,
} from "@pocket/shared";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiErrorMessage } from "@/lib/api";
import { useOptionalStoreActions, useOptionalStoreSelect } from "@/local";
import {
  useLocalUnsent,
  useLocalUnsentKnown,
  useLocalWipe,
  useToday,
} from "@/local/react";
import { SignOutDialog } from "@/ui/settings/account-section";
import { Button, buttonClasses } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { PocketShape } from "@/ui/system/pocket-shape";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { useKept } from "@/ui/system/use-kept";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { downloadUnsentExport } from "./export-plain";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  deleteConfirmed,
  readTurnedOffHere,
  stillOff,
  unsentCard,
  unsentDeleteTitle,
  unsentMayMiss,
  writeTurnedOffHere,
} from "./logic";

type DataHomeProps = {
  me: MeResponse;
  recheck: () => Promise<MeResponse>;
  variant?: "dataHome" | "stopped";
};

/**
 * The screen over the app while `open`. It covers in the very frame it is
 * asked for, with no fade: nothing of the budget shows through. Only once the
 * app is let back does it fade away over it, touching nothing meanwhile.
 */
export function DataHome({ open, ...now }: DataHomeProps & { open: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const { shown, leaving } = useKept(layer, open, now);
  return open || leaving ? (
    <DataHomeScreen {...shown} layer={layer} leaving={leaving} />
  ) : null;
}

export function DataHomeScreen({
  me,
  recheck,
  variant = "dataHome",
  layer: outer,
  leaving = false,
}: DataHomeProps & {
  layer?: RefObject<HTMLDivElement | null>;
  leaving?: boolean;
}) {
  const snackbar = useSnackbar();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const own = useRef<HTMLDivElement>(null);
  const layer = outer ?? own;
  useAlone(layer, !leaving);
  const home = me.pocket.homeDevice;
  const label = home?.label ?? "";
  const seen = home ? seenMeta(home.lastSeenAt, today).spoken : "";
  const pocketId = me.pocket.id;
  // Turned off from this browser: the phone it named (the card's wording).
  const [turnedOff] = useState(() => {
    try {
      return readTurnedOffHere(localStorage, pocketId);
    } catch {
      // The label may be unavailable. A wipe still requires a verified keep.
      return null;
    }
  });
  const stopped = variant === "stopped";
  const cardLine = (n: number): string => {
    if (turnedOff && (stopped || turnedOff.homeId === home?.id)) {
      return unsentMayMiss(n, turnedOff.homeLabel);
    }
    return unsentCard(n, stopped ? null : label);
  };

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
      data-out={leaving || undefined}
      className="m-fade fixed inset-0 z-(--z-gate) overflow-y-auto bg-surface text-on-surface"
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
            <Icon name={stopped ? "sync" : "smartphone"} size={40} />
          </div>
        </PocketShape>
        <div className="flex flex-col gap-3">
          <h1 className="text-headline-small">
            {stopped ? C.stoppedTitle : C.dataHomeTitle}
          </h1>
          <p className="text-body-large text-on-surface-variant">
            {stopped ? C.stoppedBody : dataHomeBody(label, seen)}
          </p>
        </div>
        <UnsentChanges
          line={cardLine}
          today={today}
          pocketId={pocketId}
          deletable={!stopped}
        />
        {stopped ? (
          <AddThisBrowser pocketId={pocketId} />
        ) : (
          <TurnOnHint busy={busy} onAgain={() => void again()} />
        )}
      </main>
    </div>,
    document.body,
  );
}

/** How to see the data here (the phone's path), then _J’ai activé la synchronisation_ and the app. */
function TurnOnHint({ busy, onAgain }: { busy: boolean; onAgain: () => void }) {
  return (
    <>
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
        <Button variant="primary" fullWidth loading={busy} onClick={onAgain}>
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
    </>
  );
}

/** The unsent changes this browser holds, 0 before its store is open; one value read (Y3). */
export function useUnsent(): number {
  return useOptionalStoreSelect((s) =>
    s?.phase === "ready" ? (s.sync?.unsent ?? 0) : 0,
  );
}

/**
 * _Ajouter ce navigateur_ (stopped, sync back on): deletes this browser's
 * copy, with SUPPRIMER typed when unsent changes would go, then the page
 * opens again without it and the keys' lock goes on to pairing.
 */
function AddThisBrowser({ pocketId }: { pocketId: Id }) {
  const wipe = useLocalWipe();
  const snackbar = useSnackbar();
  const count = useLocalUnsent();
  const known = useLocalUnsentKnown();
  const live = useUnsent();
  const [counted, setCounted] = useState(0);
  const unsent = Math.max(live, counted);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async (confirmed: boolean) => {
    if (busy || !known) return;
    setBusy(true);
    try {
      // The store may still be opening, or another tab just finished a keep.
      // Zero on screen is not permission to delete the browser's copy.
      const waiting = await count();
      setCounted(waiting);
      if (!confirmed && Math.max(live, waiting) > 0) {
        setAsking(true);
        return;
      }
      await wipe();
      writeTurnedOffHere(localStorage, pocketId, null);
      window.location.reload();
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="primary"
        fullWidth
        disabled={!known}
        loading={busy && !asking}
        aria-haspopup={unsent > 0 ? "dialog" : undefined}
        onClick={() => void remove(false)}
      >
        {C.addThisBrowser}
      </Button>
      <DeleteUnsentDialog
        open={asking}
        unsent={unsent}
        busy={busy}
        onClose={() => setAsking(false)}
        onConfirm={() => void remove(true)}
      />
    </>
  );
}

/**
 * Everything else on the page out of reach while the screen shows (no
 * sidebar, nothing behind it to tab to or read): `inert` and hidden from
 * assistive tech, given back as soon as it starts to go.
 */
function useAlone(layer: RefObject<HTMLElement | null>, alone: boolean) {
  useEffect(() => {
    const own = layer.current;
    if (!own || !alone) return;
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
  }, [layer, alone]);
}

/**
 * The changes this browser couldn't send (design §8.3): their plain export
 * (those changes only), or deleting them with SUPPRIMER typed (`deletable`;
 * the stopped screen's _Ajouter ce navigateur_ deletes them with the copy).
 * None: nothing.
 */
function UnsentChanges({
  line,
  today,
  pocketId,
  deletable,
}: {
  line: (n: number) => string;
  today: IsoDate;
  pocketId: Id;
  deletable: boolean;
}) {
  const store = useOptionalStoreActions();
  const wipe = useLocalWipe();
  const snackbar = useSnackbar();
  const unsent = useUnsent();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (unsent === 0 || !store) return null;

  const exportThem = async () => {
    try {
      downloadUnsentExport(await store.unsentRecords(), today);
      snackbar.show(C.exportReady);
    } catch {
      snackbar.show(C.exportFailed);
    }
  };
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await wipe();
      writeTurnedOffHere(localStorage, pocketId, null);
      // The browser's copy is gone: the screen opens again without it.
      window.location.reload();
    } catch (error) {
      setBusy(false);
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-large border border-outline-variant p-4">
      <p className="flex items-start gap-3 text-body-medium text-on-surface">
        <Icon name="sync_problem" className="mt-0.5 text-error" />
        <span>{line(unsent)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="tonal"
          icon="download"
          onClick={() => void exportThem()}
        >
          {C.exportChanges}
        </Button>
        {deletable ? (
          <Button
            variant="text"
            destructive
            aria-haspopup="dialog"
            onClick={() => setAsking(true)}
          >
            {C.deleteChanges}
          </Button>
        ) : null}
      </div>
      <DeleteUnsentDialog
        open={asking}
        unsent={unsent}
        busy={busy}
        onClose={() => setAsking(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}

/** _Supprimer ces 3 modifications ?_ with SUPPRIMER typed: they exist nowhere else. */
function DeleteUnsentDialog({
  open,
  unsent,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  unsent: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: a fresh field each time it opens
  useEffect(() => {
    setTyped("");
  }, [open]);
  return (
    <Dialog
      open={open}
      alert
      onClose={() => {
        if (!busy) onClose();
      }}
      title={unsentDeleteTitle(unsent)}
      actions={
        <>
          <Button variant="text" autoFocus disabled={busy} onClick={onClose}>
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
          if (deleteConfirmed(typed)) onConfirm();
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
  );
}
