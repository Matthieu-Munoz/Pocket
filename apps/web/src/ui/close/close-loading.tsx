import { CLOSE_TEXT } from "./close-copy";

/**
 * Loading (month-close.md § States): an indicator centered, and _Calcul du
 * mois…_ after 2 s (it fades in with a 2 s delay; the status says it at once
 * to screen readers).
 */
export function CloseLoading() {
  return (
    <div className="mx-auto flex min-h-96 w-full flex-col items-center justify-center gap-4 px-4 medium:max-w-180">
      <span
        aria-hidden
        className="size-12 rounded-full border-4 border-secondary-container border-t-primary motion-safe:animate-spin"
      />
      <p
        role="status"
        className="pocket-arrive text-body-medium text-on-surface-variant [animation-delay:2s]"
      >
        {CLOSE_TEXT.loading}
      </p>
    </div>
  );
}
