// Where the words' screen goes after _C’est noté_ (recovery-phrase.md §
// Interactions): Home, from the first run (Home opens _Premiers pas_),
// Réglages or Home's banner. Sent by _Sauvegarder maintenant_ (backup.md §
// Saving: "the words first, then the save dialog"), it carries
// `after=backup`, and once noted goes back to where the save began, which
// goes on. Turning sync off (`after=back`) only goes back: its own
// _Continuer_ saves, then asks. When this phone couldn't keep them as noted, the save would only
// ask for them again: it goes back and stops there.

export type PhraseAfter = "backup" | "back";

/** The route's `after` param, when it is one Pocket knows. */
export function phraseAfter(
  param: string | string[] | undefined,
): PhraseAfter | null {
  return param === "backup" || param === "back" ? param : null;
}

export function phraseHref(then: PhraseAfter | null) {
  return then
    ? { pathname: "/phrase" as const, params: { after: then } }
    : "/phrase";
}

/** The 12 words typed for a backup, when this phone keeps none it can trust. */
export const wordsHref = (then: PhraseAfter) => ({
  pathname: "/pair/words" as const,
  params: { after: then },
});

export function afterNoted(
  then: PhraseAfter | null,
  noted: boolean,
  d: { home(): void; back(count: number): void; save(): void },
): void {
  if (then) {
    // The words' screen.
    d.back(1);
    if (noted && then === "backup") d.save();
    return;
  }
  d.home();
}
