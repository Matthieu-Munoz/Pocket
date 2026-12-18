import Link from "next/link";
import type { ReactNode } from "react";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { ReadingBack } from "./reading-back";

/** The page's h1: focus lands there when it was opened from the app (WC6). */
const TITLE_ID = "reading-title";

/**
 * The public pages' frame (/confidentialite, /compte/supprimer): the
 * pocket mark and the wordmark in Encre back to Pocket (07-iconography
 * § Wordmark, page headers; WX17), then a reading column (720 px) of
 * sections. No navigation: anyone may read them, signed in or not; opened
 * from the app, a _Retour_ back to it (WC6).
 */
export function ReadingPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-surface text-on-surface">
      <header className="mx-auto w-full max-w-180 px-4 pt-8 medium:px-6">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-2 rounded-small focus-visible:outline-2 focus-visible:outline-primary"
        >
          <PocketGlyph bar className="h-7 w-auto" />
          <Wordmark tone="primary" className="h-8" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-180 flex-col gap-8 px-4 pt-6 pb-16 medium:px-6">
        <div className="flex flex-col gap-3">
          <ReadingBack titleId={TITLE_ID} />
          <h1
            id={TITLE_ID}
            tabIndex={-1}
            className="text-headline-large focus:outline-none max-narrow:text-title-large"
          >
            {title}
          </h1>
          <div className="text-body-large text-on-surface-variant">{intro}</div>
        </div>
        {children}
      </main>
    </div>
  );
}

/** A titled section: a heading (h2), then its paragraphs or list. */
export function ReadingSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 text-body-large">
      <h2 className="font-semibold text-title-large">{title}</h2>
      {children}
    </section>
  );
}

/** A bulleted list in the reading column. */
export function ReadingList({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 ps-6">{children}</ul>;
}

/** An inline link in running text. */
export function TextLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="rounded-small font-medium text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}
