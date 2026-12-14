// Where the words' screens go once the three words check out
// (recovery-phrase.md § Verify): Home, from Réglages or Home's banner. Sent
// by _Sauvegarder maintenant_ (backup.md § Saving: "the words first, then the
// save dialog"), they carry `after=backup` from the words to the check, and
// once verified go back past both to where the save began, which goes on.

export type PhraseAfter = "backup";

/** The route's `after` param, when it is one Pocket knows. */
export function phraseAfter(
  param: string | string[] | undefined,
): PhraseAfter | null {
  return param === "backup" ? "backup" : null;
}

export function phraseHref(then: PhraseAfter | null) {
  return then
    ? { pathname: "/phrase" as const, params: { after: then } }
    : "/phrase";
}

export function verifyHref(then: PhraseAfter | null) {
  return then
    ? { pathname: "/phrase/verify" as const, params: { after: then } }
    : "/phrase/verify";
}

export function afterVerified(
  then: PhraseAfter | null,
  d: { home: () => void; back: (count: number) => void; save: () => void },
): void {
  if (then === "backup") {
    // The words' screen and the check.
    d.back(2);
    d.save();
    return;
  }
  d.home();
}
