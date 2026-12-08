"use client";

import { useEffect, useState } from "react";

/**
 * A polite announcement made once the page is in place: a live region that
 * is filled after mount, so screen readers read it (one present at load is
 * not announced).
 */
export function Announce({ text }: { text: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), 500);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p className="sr-only" role="status">
      {said}
    </p>
  );
}
