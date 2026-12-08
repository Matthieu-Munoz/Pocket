import { ERROR_MESSAGES } from "@pocket/shared";
import { Button } from "./button";
import { Icon } from "./icon";

/**
 * A server save failed (patterns § Saving states, 4): at the top of the
 * form, above the first field, inside the form's own dialog or sheet (not a
 * page snackbar under its scrim). _Le serveur ne répond pas. Réessaie dans un
 * moment._ with _Réessayer_; the form keeps every value. Error colour on the
 * icon only.
 */
export function FormError({
  message = ERROR_MESSAGES.server,
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center gap-3 rounded-medium bg-surface-container-high py-2 ps-4 pe-2"
    >
      <Icon name="error" className="text-error" />
      <p className="flex-1 text-body-medium text-on-surface">{message}</p>
      <Button variant="text" onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}

/** The polite live region that reads _[n] champs à corriger_ on submit. */
export function FieldsToFix({ message }: { message: string }) {
  return (
    <p aria-live="polite" className="sr-only">
      {message}
    </p>
  );
}
