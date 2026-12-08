import type { Metadata } from "next";
import { Suspense } from "react";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

/** screens/login.md § Web layout: a centered 360px column, no navigation. */
export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="flex w-full max-w-90 flex-col items-center">
        <h1 className="sr-only">Connexion à Pocket</h1>
        <PocketGlyph />
        <Wordmark className="mt-3 h-8" />
        {/* The form reads ?next and ?expired, which only exist per request. */}
        <Suspense fallback={<div className="mt-10 h-52 w-full" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
