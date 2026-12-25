import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { PhraseScreen } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.phraseTitle };

/** /phrase/new: the words that will replace the ones in use, once noted. */
export default function NewPhrasePage() {
  return <PhraseScreen fresh />;
}
