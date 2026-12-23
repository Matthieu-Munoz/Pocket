// Bringing the first field to fix into view after an invalid save
// (patterns § When to validate, R14). The React side is FieldAnchor.tsx.
import { motion } from "@pocket/tokens";

const OPENS_MS = motion.webStandard.spatialDefault.duration;

/**
 * Runs `reveal` once the messages are drawn. When the save also `opens` the
 * block that holds the field (_Plus d'options_), once its height is there:
 * the screen can't scroll past what it holds.
 */
export function onceDrawn(reveal: () => void, opens = false): void {
  if (opens) setTimeout(reveal, OPENS_MS);
  else requestAnimationFrame(reveal);
}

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

/**
 * Where accessibility focus goes: the field's own control (its input or
 * select), which TalkBack can focus, else the anchor's wrapper.
 */
export function focusOf<T>(anchor: { control: T | undefined; wrapper: T }): T {
  return anchor.control ?? anchor.wrapper;
}
