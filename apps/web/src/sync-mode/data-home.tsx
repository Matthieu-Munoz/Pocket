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
// changes are unsent with their export, and _Ajouter ce navigateur_, which
// asks, deletes this copy (SUPPRIMER typed when changes would go) and goes on
// to pairing.
import {
  type Id,
  type IsoDate,
  type MeResponse,
  seenMeta,
} from "@pocket/shared";
import {
  type ComponentProps,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useUnnotedWords } from "@/keys/use-phrase";
import { apiErrorMessage } from "@/lib/api";
import { useOptionalStoreActions, useOptionalStoreSelect } from "@/local";
import { StakesMovedError } from "@/local/leave";
import {
  useLocalUnsent,
  useLocalUnsentKnown,
  useLocalWipe,
  useToday,
} from "@/local/react";
import { LeaderSilentError } from "@/local/tabs";
import { unsentInBrowser } from "@/local/wipe";
import { ACCOUNT_DIALOGS } from "@/ui/settings/account-dialogs-copy";
import { SignOutDialog } from "@/ui/settings/account-section";
import { asksToType, useStakes } from "@/ui/settings/stakes";
import { Button, buttonClasses } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { PocketShape } from "@/ui/system/pocket-shape";
import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";
import { useKept } from "@/ui/system/use-kept";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { downloadUnsentExport } from "./export-plain";
import {
  SYNC_MODE_COPY as C,
  dataHomeBody,
  readTurnedOffHere,
  stillOff,
  unsentCard,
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
  const own = useRef<HTMLDivElement>(null);
  const layer = outer ?? own;
  useAlone(layer, !leaving);
  return createPortal(
    <div
      ref={layer}
      data-out={leaving || undefined}
      // Its own snackbars: the app's are behind it, out of reach with the
      // rest. No dock nor sidebar here for them to stay clear of.
      className="m-fade fixed inset-0 z-(--z-gate) overflow-y-auto bg-surface text-on-surface [--spacing-dock:0px] [--spacing-navigation-rail:0px] [--spacing-web-sidebar:0px]"
    >
      <SnackbarProvider>
        <DataHomeContent me={me} recheck={recheck} variant={variant} />
      </SnackbarProvider>
    </div>,
    document.body,
  );
}

function DataHomeContent({ me, recheck, variant }: DataHomeProps) {
  const snackbar = useSnackbar();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const home = me.pocket.homeDevice;
  const label = home?.label ?? null;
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

  return (
    <>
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
    </>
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
 * copy once confirmed, with SUPPRIMER typed when unsent changes would go,
 * then the page opens again without it and the keys' lock goes on to
 * pairing. Either question offers the whole copy's plain export first.
 */
function AddThisBrowser({ pocketId }: { pocketId: Id }) {
  const removeCopy = useRemoveCopy(pocketId);
  const snackbar = useSnackbar();
  const count = useLocalUnsent();
  const known = useLocalUnsentKnown();
  const live = useUnsent();
  const words = useUnnotedWords();
  const [unsent, setUnsent] = useState(0);
  const [asking, setAsking] = useState(false);
  const stakes = useStakes({ unsent, words: words || false }, asking, pocketId);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    if (busy || !known) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      // Not what was shown any more: the dialog says it, and asks again.
      if (!(error instanceof StakesMovedError))
        snackbar.show(deletionMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const ask = () =>
    run(async () => {
      // The store may still be opening, or another tab just finished a keep.
      // Zero on screen is not permission to delete the browser's copy.
      setUnsent(Math.max(live, await count()));
      setAsking(true);
    });
  const confirm = () => void run(async () => removeCopy(await stakes.agree()));
  const typing = asksToType(stakes.shown);
  // One question can take the other's place: the one that left closes nothing.
  const close = (typed: boolean) => {
    if (typed === typing) setAsking(false);
  };
  return (
    <>
      <Button
        variant="primary"
        fullWidth
        disabled={!known || words === undefined}
        loading={busy && !asking}
        aria-haspopup="dialog"
        onClick={() => void ask()}
      >
        {C.addThisBrowser}
      </Button>
      <CopyDialog
        kind="AddBrowserDialog"
        open={asking && !typing}
        unsent={0}
        busy={busy}
        onClose={() => close(false)}
        onConfirm={confirm}
      />
      <CopyDialog
        kind="DeleteUnsentDialog"
        open={asking && typing}
        unsent={stakes.shown.unsent ?? 0}
        exportable
        words={stakes.shown.words}
        typed={stakes.typed}
        onType={stakes.setTyped}
        busy={busy}
        onClose={() => close(true)}
        onConfirm={confirm}
      />
    </>
  );
}

/** The copy is still on this browser. */
class CopyKeptError extends Error {}
const deletionMessage = (error: unknown) =>
  error instanceof CopyKeptError
    ? ACCOUNT_DIALOGS.deleteLocalFailed
    : apiErrorMessage(error);

/**
 * Deletes this browser's copy, asked for and confirmed, then opens the page
 * again without it. `through`: the last unsent edit the confirmation covered;
 * a later one keeps the store (`deleteIfConfirmed`).
 */
function useRemoveCopy(pocketId: Id) {
  const wipe = useLocalWipe();
  return async (through: number) => {
    await wipe({ through, confirmed: true }).catch(() => {
      throw new CopyKeptError();
    });
    writeTurnedOffHere(localStorage, pocketId, null);
    window.location.reload();
  };
}

type Dialogs = typeof import("./delete-unsent-dialog");

/** A dialog, fetched as the screen shows: no page of the app waits for it. */
function CopyDialog({
  kind,
  ...props
}: ComponentProps<Dialogs["DeleteUnsentDialog"]> & { kind: keyof Dialogs }) {
  const [loaded, setLoaded] = useState<Dialogs | null>(null);
  const { open, onClose } = props;
  const closed = useRef(onClose);
  closed.current = onClose;
  useEffect(() => {
    if (loaded) return;
    import("./delete-unsent-dialog").then(
      (m) => setLoaded(m),
      // Asked for again by the next press.
      () => open && closed.current(),
    );
  }, [loaded, open]);
  const Dialog = loaded?.[kind];
  return Dialog ? <Dialog {...props} /> : null;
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
  const removeCopy = useRemoveCopy(pocketId);
  const snackbar = useSnackbar();
  const unsent = useUnsent();
  const words = useUnnotedWords();
  const [counted, setCounted] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const stakes = useStakes(
    { unsent: Math.max(unsent, counted), words: words || false },
    asking,
    pocketId,
  );
  if (unsent === 0 || !store) return null;

  const exportThem = async () => {
    try {
      downloadUnsentExport(await store.unsentRecords(), today);
      snackbar.show(C.exportReady);
    } catch (error) {
      snackbar.show(
        error instanceof LeaderSilentError
          ? apiErrorMessage(error)
          : C.exportFailed,
      );
    }
  };
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await removeCopy(await stakes.agree());
    } catch (error) {
      setBusy(false);
      if (error instanceof StakesMovedError) return;
      snackbar.show(deletionMessage(error));
    }
  };

  const ask = async () => {
    try {
      setCounted(await unsentInBrowser(pocketId));
      setAsking(true);
    } catch (error) {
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
            onClick={() => void ask()}
          >
            {C.deleteChanges}
          </Button>
        ) : null}
      </div>
      <CopyDialog
        kind="DeleteUnsentDialog"
        open={asking}
        unsent={stakes.shown.unsent ?? 0}
        words={stakes.shown.words}
        typed={stakes.typed}
        onType={stakes.setTyped}
        busy={busy}
        onClose={() => setAsking(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
