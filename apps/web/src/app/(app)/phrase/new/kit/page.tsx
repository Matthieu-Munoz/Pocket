import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { KitPage } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.kitTitle };

/** /phrase/new/kit: the new words' kit; printed, they replace the old ones. */
export default function NewRecoveryKitPage() {
  return <KitPage fresh />;
}
