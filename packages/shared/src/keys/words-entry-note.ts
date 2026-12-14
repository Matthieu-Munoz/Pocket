// _J’ai mes 12 mots_'s note under the fields, for both apps (09-content
// § Keys): wrong words, the envelope not on the relay yet, offline. Anything
// else is left to the app (null).
import { ApiError } from "../api/errors";
import { PhraseError } from "../crypto/types";
import { KEYS_COPY } from "./copy";
import { NoEnvelopeError, WrongWordsError } from "./first-key";

export function wordsEntryNote(error: unknown): string | null {
  if (error instanceof NoEnvelopeError) return KEYS_COPY.wordsNotYet;
  if (error instanceof WrongWordsError || error instanceof PhraseError) {
    return KEYS_COPY.wrongWords;
  }
  if (error instanceof ApiError) return KEYS_COPY.online;
  return null;
}
