import { CHECKIN_COPY } from "@pocket/shared";
import { CheckInPage } from "./checkin-screen";

/** Loading (weekly-check-in.md § States): skeleton blocks per section. */
export function CheckInLoading() {
  return (
    <CheckInPage>
      <h1 className="text-headline-small text-on-surface medium:text-headline-large">
        {CHECKIN_COPY.title}
      </h1>
      <div aria-hidden data-skeleton="" className="flex flex-col gap-8">
        {[1, 3, 2, 2].map((rows, section) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: static blocks
            key={section}
            className="flex flex-col gap-3"
          >
            <div className="h-5 w-40 rounded-small bg-surface-container-high" />
            {Array.from({ length: rows }, (_, r) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: static blocks
                key={r}
                className="flex h-touch-target items-center gap-3"
              >
                <div className="size-avatar shrink-0 rounded-full bg-surface-container-high" />
                <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
                <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </CheckInPage>
  );
}
