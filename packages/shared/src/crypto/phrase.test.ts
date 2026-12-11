import { describe, it } from "vitest";

describe("the recovery phrase", () => {
  it.todo("C2: newPhrase gives 12 words of the French list, checksum valid");
  it.todo(
    "C2: phraseEntropy round trip; the vectors' entropy gives the vectors' word indices",
  );
  it.todo("C2: matchWord('ecole') and matchWord('ÉCOLE') give ['école']");
  it.todo(
    "C2: the French list is unique without accents and on its first four letters (else switch to English, in the plan)",
  );
  it.todo(
    "C2: a wrong checksum throws PhraseError with no index; an unknown word, its index",
  );
});
