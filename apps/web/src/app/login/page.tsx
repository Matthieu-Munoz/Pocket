import type { Metadata } from "next";
import { Suspense } from "react";
import { PocketShape } from "@/ui/system/pocket-shape";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

/**
 * screens/login.md § Web layout, rebranded: the top half is the screen's
 * brand surface (an Encre pocket: the mark with its yellow bar and the
 * wordmark in white), the form below in a centered 360px column. No
 * navigation.
 */
export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-surface">
      <h1 className="sr-only">Connexion à Pocket</h1>
      <PocketShape
        tone="brand"
        topRadius={0}
        depth={40}
        className="flex min-h-[45dvh] flex-col items-center justify-center gap-4 px-4 pt-12 pb-16"
      >
        <PocketGlyph tone="onBrand" bar className="size-16" />
        <Wordmark tone="onBrand" className="h-9" />
      </PocketShape>
      <div className="flex flex-1 justify-center px-4 pb-12">
        <div className="w-full max-w-90">
          {/* The form reads ?next and ?expired, which only exist per request. */}
          <Suspense fallback={<div className="mt-10 h-52 w-full" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
