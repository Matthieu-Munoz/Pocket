// Form-level error helpers (patterns § Saving states, Accessibility): on
// submit, a polite live region reads _[n] champs à corriger_ before focus
// moves to the first field to fix.

/** _2 champs à corriger_ (09-content § Forms); _1 champ à corriger_. */
export function fieldsToFix(n: number): string {
  return n === 1 ? "1 champ à corriger" : `${n} champs à corriger`;
}

/**
 * Focuses the first field marked `aria-invalid="true"` inside `root` and
 * returns how many there are (0: nothing to fix). Put `fieldsToFix(n)` in a
 * polite live region first (FormError's `FieldsToFix`).
 */
export function focusFirstInvalid(root: ParentNode): number {
  const invalid = Array.from(
    root.querySelectorAll<HTMLElement>('[aria-invalid="true"]'),
  );
  invalid[0]?.focus();
  return invalid.length;
}
