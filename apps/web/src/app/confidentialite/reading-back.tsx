"use client";

import { useEffect, useState } from "react";
import { appScreenOf, previousEntryUrl } from "@/ui/close/app-screen";
import { Button } from "@/ui/system/button";

/** _Retour_ (09-content § Back a step). */
const BACK = "Retour";

/**
 * Opened from the app (Réglages' _Confidentialité_, WC6): _Retour_ goes back
 * to it, and focus starts on the page's title, not on `body`. Otherwise
 * (from the sign-in, or typed) it links to the start page.
 */
export function ReadingBack({ titleId }: { titleId: string }) {
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    if (appScreenOf(previousEntryUrl(), window.location.origin) === null) {
      return;
    }
    setInApp(true);
    document.getElementById(titleId)?.focus();
  }, [titleId]);
  // Not from the app (the sign-in, or typed): _Retour_ is the way home, so
  // the page is never a dead end on a phone (FO-28).
  if (!inApp)
    return (
      <Button
        variant="text"
        icon="arrow_back"
        flush="start"
        className="self-start"
        href="/"
      >
        {BACK}
      </Button>
    );
  return (
    <Button
      variant="text"
      icon="arrow_back"
      flush="start"
      className="self-start"
      // The entry it came from, as the browser's Back (the router follows).
      onClick={() => window.history.back()}
    >
      {BACK}
    </Button>
  );
}
