// Add while its chunk or the browser's store loads (findings ledger RW14,
// RC12): screen 1 still, where the amount, the segmented row and the keypad
// land.
import { cx } from "@/ui/system/cx";

const BLOCK = "bg-surface-container-high";

/**
 * Screen 1 as still blocks: the bar, the amount, _Dépense · Revenu ·
 * Virement_, then the keypad's twelve digits, backspace and the tall save
 * key, in the keypad's own grid. As a page, or in the dialog's frame over
 * the page (`dialog`); _Ouverture…_ for a screen reader.
 */
export function AddSkeleton({
  container = "page",
}: {
  container?: "dialog" | "page";
}) {
  return (
    <div
      className={cx(
        container === "page"
          ? "mx-auto flex min-h-[calc(100dvh-var(--spacing-navigation-bar))] w-full max-w-dialog-max-width flex-col medium:min-h-0 medium:pt-10"
          : "fixed inset-0 z-(--z-snackbar) flex flex-col bg-surface medium:inset-x-6 medium:top-1/2 medium:mx-auto medium:max-w-dialog-max-width medium:-translate-y-1/2 medium:rounded-extra-large medium:bg-object medium:shadow-level3",
      )}
    >
      <div
        aria-hidden
        data-skeleton=""
        className="flex flex-1 flex-col medium:flex-none"
      >
        <div className="flex min-h-14 items-center px-2">
          <span className={cx("size-10 rounded-full", BLOCK)} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-6">
          <span
            data-amount-block=""
            className={cx("h-16 w-40 rounded-medium", BLOCK)}
          />
          <span
            data-segmented-block=""
            className={cx("h-10 w-full max-w-80 rounded-full", BLOCK)}
          />
        </div>
        <div className="rounded-t-extra-large bg-surface-container-low p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-4 gap-2 [grid-template-rows:repeat(4,minmax(var(--spacing-keypad-key-min-height),1fr))]">
            {Array.from({ length: 12 }, (_, key) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: still blocks
                key={key}
                data-key-block=""
                className="rounded-large bg-field"
                style={{
                  gridRow: Math.floor(key / 3) + 1,
                  gridColumn: (key % 3) + 1,
                }}
              />
            ))}
            <span
              data-key-block=""
              className="rounded-large bg-field"
              style={{ gridRow: 1, gridColumn: 4 }}
            />
            <span
              data-key-block=""
              className={cx("rounded-large", BLOCK)}
              style={{ gridRow: "2 / span 3", gridColumn: 4 }}
            />
          </div>
        </div>
      </div>
      <p className="sr-only" role="status">
        Ouverture…
      </p>
    </div>
  );
}
