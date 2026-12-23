import type { ReactNode } from "react";

/**
 * A line of a skeleton: the words that will be there, unseen, on the tint. It
 * wraps as they do, at any width and text size (200 % included), so it keeps
 * their height. Inside an `aria-hidden` skeleton.
 */
export function Bone({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-small bg-surface-container-high box-decoration-clone">
      <span className="invisible">{children}</span>
    </span>
  );
}
