import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { PhraseScreen } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.phraseTitle };

/** /phrase: the 12 words, visible at once (recovery-phrase.md). */
export default function PhrasePage() {
  return <PhraseScreen />;
}
