import type { Metadata } from "next";
import { RequestTimeHole } from "@/app/at-request-time";
import { MissingPage } from "./error";

export const metadata: Metadata = { title: { absolute: "Pocket" } };

/**
 * A web page that doesn't exist (R6, 09-content § Empty states): the empty
 * state with _Aller au plan_, in French instead of Next's English 404.
 */
export default function NotFound() {
  return (
    <main className="min-h-dvh bg-surface px-4">
      <MissingPage />
      <RequestTimeHole />
    </main>
  );
}
