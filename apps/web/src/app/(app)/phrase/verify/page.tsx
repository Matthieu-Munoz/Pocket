import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { VerifyScreen } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.verifyTitle };

/** /phrase/verify: three words typed back (recovery-phrase.md § Verify three words). */
export default function VerifyPage() {
  return <VerifyScreen />;
}
