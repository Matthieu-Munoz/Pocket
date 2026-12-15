"use client";
import { KEYS_COPY as C, isPocketCode, PAIRING_PATH } from "@pocket/shared";
import { useEffect, useState } from "react";
import { buttonClasses } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";

/**
 * _Ouvrir dans Pocket_ for the code after the address's #, read in the
 * browser only and dropped from the address bar at once (it holds the
 * secret); _Ce code est incomplet…_ without a whole one. Sends nothing.
 */
export function OpenInPocket() {
  /** The code's `pocket://` link; null: none or a broken one; undefined: not read yet. */
  const [link, setLink] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const { hash } = window.location;
      const open = `pocket:/${PAIRING_PATH}${hash}`;
      setLink(isPocketCode(open) ? open : null);
      if (hash === "") return;
      // After Next's router has taken over `history` (its own effect runs
      // after this one), so its copy of the address drops the code too.
      clearTimeout(timer);
      timer = setTimeout(
        () => window.history.replaceState(null, "", window.location.pathname),
        0,
      );
    };
    read();
    // Another code scanned into the same tab changes the # only.
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", read);
    };
  }, []);

  return (
    <div className="min-h-12">
      {link ? (
        // A plain link: Next's router knows nothing of `pocket://`.
        <a href={link} className={buttonClasses({ variant: "primary" })}>
          <Icon name="smartphone" size={20} />
          {C.openInPocket}
        </a>
      ) : link === null ? (
        <p role="status" className="flex items-center gap-2 text-body-large">
          <Icon name="info" size={20} />
          {C.codeIncomplete}
        </p>
      ) : null}
    </div>
  );
}
