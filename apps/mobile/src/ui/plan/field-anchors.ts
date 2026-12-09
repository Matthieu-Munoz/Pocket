// Bringing the first field to fix into view after an invalid save
// (patterns § When to validate, R14). The React side is FieldAnchor.tsx.

/**
 * The scroll offset that puts a field `margin` below the scroll view's top.
 * `fieldTop` and `viewTop` are window coordinates (`measureInWindow`),
 * `scrolled` the view's current offset.
 */
export function revealOffset(at: {
  fieldTop: number;
  viewTop: number;
  scrolled: number;
  margin: number;
}): number {
  return Math.max(0, at.scrolled + at.fieldTop - at.viewTop - at.margin);
}
