// An invalid submit (patterns § When to validate, R14): the fields in error
// in the form's order, the announcement read before focus moves to the first
// one. Shared by the Plan editors and the setup sheets.

/** _3 champs à corriger_, only when more than one field is wrong (09-content § Controls). */
export function invalidAnnouncement(count: number): string {
  return count > 1 ? `${count} champs à corriger` : "";
}

/** The fields that have a message, in `order`. */
export function invalidFields<F extends string>(
  order: readonly F[],
  errors: Partial<Record<F, string | null | undefined>>,
): F[] {
  return order.filter((field) => Boolean(errors[field]));
}

/** Moves focus to the element with `id` and scrolls it into view. */
export function focusField(id: string | undefined): void {
  if (!id || typeof document === "undefined") return;
  const el = document.getElementById(id);
  el?.focus();
  el?.scrollIntoView?.({ block: "center" });
}
