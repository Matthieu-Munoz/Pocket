import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { RequestTimeHole } from "@/app/at-request-time";
import { ReadingPage } from "@/app/confidentialite/reading-page";
import { OpenInPocket } from "./open-in-pocket";

export const metadata: Metadata = {
  title: KEYS_COPY.codePageTitle,
  robots: { index: false, follow: false },
};

/**
 * /appareil, public: where a pairing code leads a browser (pairing.md § The
 * code's page). Android opens the same address in Pocket when it is
 * installed. The code's parts come after the #, which no server receives.
 */
export default function PairingCodePage() {
  return (
    <ReadingPage
      title={KEYS_COPY.codePageTitle}
      intro={<p>{KEYS_COPY.codePageBody}</p>}
    >
      <OpenInPocket />
      <RequestTimeHole />
    </ReadingPage>
  );
}
