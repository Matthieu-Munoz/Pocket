import { COMPTES_COPY as copy } from "@pocket/shared";
import styles from "@/ui/accounts/comptes-screen.module.css";
import { TitleHeader } from "@/ui/bars/title-header";
import { PocketSkeleton } from "@/ui/objects/pocket-skeleton";

/** One quiet loading announcement. Keep all the placeholders still. */
export function AccountsSkeleton() {
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <TitleHeader title={copy.title} subtitle="" />
      </div>
      <div className={styles.grid} aria-hidden data-skeleton="">
        <div className={styles.list}>
          <PocketSkeleton
            blocks={[
              "h-4 w-2/5",
              "mt-5 h-12 w-2/3",
              "mt-5 h-account-line w-full",
            ]}
          />
          <div className="mt-12 grid grid-cols-3 gap-3">
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                data-pot-block=""
                className="h-21 rounded-t-medium rounded-b-[50%_1.875rem] bg-surface-container-high"
              />
            ))}
          </div>
          <div className="mt-12 grid gap-(--spacing-spending-bar-gap)">
            {[0, 1].map((key) => (
              <div
                key={key}
                data-bar-block=""
                className="h-spending-bar rounded-small bg-surface-container-high"
              />
            ))}
          </div>
        </div>
      </div>
      <p className="sr-only" role="status">
        {copy.loading}
      </p>
    </div>
  );
}
