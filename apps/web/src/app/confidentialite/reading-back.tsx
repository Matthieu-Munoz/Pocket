"use client";

import { useEffect, useState } from "react";
import { appScreenOf, previousEntryUrl } from "@/ui/close/close-view";
import { Button } from "@/ui/system/button";

/** _Retour_ (09-content § Back a step). */
const BACK = "Retour";

/**
 * Opened from the app (Réglages' _Confidentialité_, WC6): _Retour_ goes back
 * to it, and focus starts on the page's title, not on `body`. Signed out
 * (from the sign-in, or typed), the page stays as it is: nothing shows.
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
  if (!inApp) return null;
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
