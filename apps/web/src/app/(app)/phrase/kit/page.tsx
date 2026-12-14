import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { KitPage } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.kitTitle };

/** /phrase/kit: the recovery kit, in the browser's print dialog. */
export default function RecoveryKitPage() {
  return <KitPage />;
}
