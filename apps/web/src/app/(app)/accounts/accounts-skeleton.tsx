import { COMPTES_COPY as copy } from "@pocket/shared";
import styles from "@/ui/accounts/comptes-screen.module.css";
import { TitleHeader } from "@/ui/bars/title-header";
import { Pocket } from "@/ui/objects/pocket-pager";

/** One quiet loading announcement. Keep all the placeholders still. */
export function AccountsSkeleton() {
  const blocks = (
    <div className="flex flex-col gap-5 p-pocket-inset">
      <div className="h-4 w-2/5 rounded-small bg-on-brand/15" />
      <div className="h-12 w-2/3 rounded-small bg-on-brand/15" />
      <div className="h-account-line rounded-small bg-on-brand/15" />
    </div>
  );
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <TitleHeader title={copy.title} subtitle="" />
      </div>
      <div className={styles.grid} aria-hidden data-skeleton="">
        <div className={styles.list}>
          <Pocket
            pages={[{ id: "loading", name: copy.title, content: blocks }]}
          />
          <div className="mt-12 grid grid-cols-3 gap-3">
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                data-pot-block=""
                className="h-21 rounded-[12px_12px_50%_50%/12px_12px_30px_30px] bg-surface-container-high"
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
