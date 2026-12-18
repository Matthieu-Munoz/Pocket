import { FAILURE_COPY } from "@pocket/shared";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";

/**
 * A save that failed inside a sheet or on a slip (findings ledger RW4,
 * RC20; patterns § Saving states 4): FormError's icon in the error colour,
 * the sentence in ink at the object scale, and _Réessayer_ when the sheet
 * has no retry of its own (a slip's own button retries). The sheet keeps
 * every value.
 */
export function SheetError({
  message,
  onRetry,
}: {
  /** `apiErrorMessage(e)`, never a raw `e.message`. */
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 py-1 text-object-detail text-on-surface"
    >
      <Icon name="error" size={20} className="shrink-0 text-error" />
      <p className="min-w-0 flex-1">{message}</p>
      {onRetry ? (
        <Button size="object" variant="text" onClick={onRetry}>
          {FAILURE_COPY.retry}
        </Button>
      ) : null}
    </div>
  );
}
