import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/ui/system/wordmark";

/**
 * The public pages' frame (/confidentialite, /compte/supprimer): the
 * wordmark back to Pocket, then a reading column (720 px) of sections. No
 * navigation: anyone may read them, signed in or not.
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
          className="inline-flex min-h-12 items-center rounded-small focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Wordmark className="h-8" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-180 flex-col gap-8 px-4 pt-6 pb-16 medium:px-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-headline-large max-[18.75rem]:text-title-large">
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
      <h2 className="text-title-large">{title}</h2>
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
      className="text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}
