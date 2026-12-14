// _J’ai mes 12 mots_'s note under the fields (09-content § Keys): the words
// that don't open the envelope, the envelope not on the relay yet (the short
// gap after the home turns sync back on, before it uploads it), offline.
import { describe, expect, it } from "vitest";
import { ApiError } from "../api/errors";
import { PhraseError } from "../crypto/types";
import { KEYS_COPY } from "./copy";
import { NoEnvelopeError, WrongWordsError } from "./first-key";
import { wordsEntryNote } from "./words-entry-note";

describe("the words entry's note", () => {
  it("no envelope on the relay yet: the words can't be checked yet", () => {
    expect(wordsEntryNote(new NoEnvelopeError())).toBe(
      "Tes mots ne peuvent pas encore être vérifiés. Ouvre Pocket sur le téléphone qui garde ton budget, puis réessaie.",
    );
    expect(KEYS_COPY.wordsNotYet).toBe(wordsEntryNote(new NoEnvelopeError()));
  });

  it("wrong words: Ces mots n’ouvrent pas ce Pocket", () => {
    expect(wordsEntryNote(new WrongWordsError())).toBe(KEYS_COPY.wrongWords);
    expect(wordsEntryNote(new PhraseError(null))).toBe(KEYS_COPY.wrongWords);
  });

  it("the relay unreachable: Disponible en ligne", () => {
    expect(wordsEntryNote(new ApiError(0, "network", "down"))).toBe(
      "Disponible en ligne",
    );
  });

  it("anything else is left to the app", () => {
    expect(wordsEntryNote(new Error("store"))).toBeNull();
  });
});
