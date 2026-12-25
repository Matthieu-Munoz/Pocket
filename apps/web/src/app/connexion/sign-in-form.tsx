"use client";

import type { SignInResponse } from "@pocket/shared";
import { type FormEvent, useEffect, useState } from "react";
import { api, trackedFetch } from "@/lib/api";
import { useSearchParams } from "@/lib/route";
import { budgetUsed, wiping } from "@/local/wipe-mark";
import { onWipeFailed, takeWipeFailed } from "@/local/wipe-note";
import { placeAfterSignIn, soon } from "@/ui/pocket/sign-in-place";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { TextField } from "@/ui/system/text-field";
import { GoogleButton } from "./google-button";
import { safeNextPath } from "./next-path";
import { SIGN_IN_COPY as C, signInNote } from "./sign-in-copy";
import { finishSignIn, postGoogleToken } from "./sign-in-flow";

const browserFetch = trackedFetch((url, init) => window.fetch(url, init));

const signedInPocket = () => api.me().then(({ pocket }) => pocket.id);

/** The neutral outlined note in the one slot above the button (never red, never filled). */
export function SignInNote({ text }: { text: string }) {
  return (
    <p className="flex w-full items-start gap-3 rounded-medium border border-outline-variant px-4 py-3 text-left text-body-medium text-on-surface">
      <Icon name="info" size={24} className="text-on-surface-variant" />
      <span className="min-w-0 flex-1 pt-0.5">{text}</span>
    </p>
  );
}

/**
 * The sign-in card's door (sign-in.md § States): the note slot, the dev
 * sign-in when the server allows it, Google's button. Reads `?next` and
 * `?expired`; a sign-in that went through goes to `next` (a full load, so the
 * app starts on the new session), on the record that was open there
 * when the same account signs in again.
 */
export function SignInForm({
  googleClientId,
  devSignIn,
}: {
  /** The web client id, or null when the server has none (Google can't open). */
  googleClientId: string | null;
  /** `POCKET_DEV_SIGN_IN`: never in production. */
  devSignIn: boolean;
}) {
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const [note, setNote] = useState<string | null>(() => {
    if (params.get("expired") === "1") return C.expired;
    if (googleClientId === null && !devSignIn) return C.googleDown;
    return null;
  });
  const [busy, setBusy] = useState(false);
  // Read once this page is in the browser: the sign-out left it in this tab,
  // or this page finishes it.
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const what = takeWipeFailed();
      if (what) setLeft(what === "kept" ? C.wipeKept : C.wipeFailed);
    };
    read();
    return onWipeFailed(read);
  }, []);
  // One slot: what is left here first, then what the sign-in itself says.
  const said = [left, note].filter(Boolean).join(" ") || null;

  async function signIn(request: () => Promise<SignInResponse>) {
    if (busy) return;
    setBusy(true);
    try {
      finishSignIn(await request(), window.sessionStorage);
      // Stays busy while the next page loads.
      const place = await placeAfterSignIn(
        next,
        window.location.hash,
        signedInPocket,
      );
      // An earlier sign-out nobody saw end is over with this sign-in, unless
      // it was another account's.
      if (wiping()?.asked)
        await budgetUsed((await soon(signedInPocket)) ?? undefined);
      window.location.replace(place);
    } catch (error) {
      setBusy(false);
      setNote(signInNote(error));
    }
  }

  return (
    <div className="flex w-full flex-col items-center">
      {/* The slot is always there, so a note that appears is read (polite). */}
      <div role="status" className="w-full">
        <Reveal show={said !== null} swap={said ?? undefined}>
          <div className="pt-4">
            <SignInNote text={said ?? ""} />
          </div>
        </Reveal>
      </div>
      {devSignIn ? (
        <DevSignIn
          busy={busy}
          onSubmit={(email) =>
            void signIn(() => api.authDev({ body: { email, client: "web" } }))
          }
        />
      ) : null}
      {googleClientId ? (
        <div className="mt-4 w-full">
          <GoogleButton
            clientId={googleClientId}
            disabled={busy}
            onCredential={(idToken, nonce) =>
              void signIn(() =>
                postGoogleToken(browserFetch, { idToken, nonce }),
              )
            }
            onUnavailable={() => setNote(C.googleDown)}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * `POCKET_DEV_SIGN_IN` only (sign-in.md § States, _Dev sign-in_): an email
 * for a test account, signed in as the fake identity `dev:<email>`. Not
 * Pocket copy: no one but a developer ever sees it.
 */
function DevSignIn({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (email.trim()) onSubmit(email.trim());
  };
  return (
    <form
      onSubmit={submit}
      aria-label="Connexion de test"
      className="mt-4 flex w-full flex-col gap-2 text-left"
    >
      <TextField
        label="E-mail de test"
        name="email"
        type="email"
        autoComplete="off"
        value={email}
        readOnly={busy}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" variant="secondary" fullWidth loading={busy}>
        Connexion de test
      </Button>
    </form>
  );
}
