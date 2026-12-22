import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { env } from "@/server/env";
import { Button } from "@/ui/system/button";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { SIGN_IN_COPY as C } from "./sign-in-copy";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: C.title };

/**
 * /connexion (sign-in.md § Web layout): the brand surface, a 400 px card with
 * the mark and the wordmark (the page's h1, _Pocket_), _Ton budget
 * personnel_, the note slot, Google's button, _Confidentialité_.
 */
export default function SignInPage() {
  return (
    <main className="grid min-h-dvh grid-cols-1 place-items-center bg-brand px-4 max-[248px]:px-1 py-12">
      <div className="flex w-full max-w-100 flex-col items-center rounded-extra-large bg-object px-8 max-narrow:px-2 max-[248px]:px-1 pt-12 pb-6 text-center">
        <h1 className="flex items-center gap-2.5">
          <PocketGlyph tone="primary" className="h-9 w-auto max-narrow:h-7" />
          <Wordmark tone="primary" className="h-10 max-narrow:h-7" />
        </h1>
        <p className="mt-3 text-body-large text-pencil">{C.tagline}</p>
        {/* The door reads ?next and ?expired, and the server's settings, per request. */}
        <Suspense fallback={<div className="mt-4 min-h-11 w-full" />}>
          <SignInDoor />
        </Suspense>
        <Button variant="text" href="/confidentialite" className="mt-3">
          {C.privacy}
        </Button>
      </div>
    </main>
  );
}

/** The web client id, or null when unset (the page still opens). */
function googleClientId(): string | null {
  try {
    return env.GOOGLE_CLIENT_ID;
  } catch {
    return null;
  }
}

async function SignInDoor() {
  // Read at request time, never at build time.
  await connection();
  return (
    <SignInForm
      googleClientId={googleClientId()}
      devSignIn={env.POCKET_DEV_SIGN_IN}
    />
  );
}
