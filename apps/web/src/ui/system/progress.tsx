import { cx } from "./cx";

/** The 18px circular indicator a button shows while it saves (size.buttonProgress). */
export function ButtonProgress({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-block size-button-progress shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin",
        className,
      )}
    />
  );
}
