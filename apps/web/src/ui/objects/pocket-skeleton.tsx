import { cx } from "@/ui/system/cx";
import { Pocket } from "./pocket-pager";

/** Home's pocket: its label, the figure, the pace. */
const HOME_BLOCKS = ["h-4 w-32", "mt-5 h-16 w-56", "mt-6 mb-2 h-10 w-44"];

/**
 * The pocket while a screen loads (findings ledger WS-12, RC12): the real
 * `Pocket`, so its corners, mouth and size are the loaded one's, holding
 * still blocks at one opacity in its own ink. `blocks` sizes them (Tailwind
 * height, width and margin classes), top to bottom.
 */
export function PocketSkeleton({
  blocks = HOME_BLOCKS,
  className,
}: {
  blocks?: readonly string[];
  className?: string;
}) {
  return (
    <Pocket
      className={className}
      pages={[
        {
          id: "loading",
          name: "",
          content: (
            <div
              aria-hidden
              data-skeleton=""
              className="px-pocket-inset pt-4 pb-2"
            >
              {blocks.map((block, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: still blocks
                  key={i}
                  className={cx(
                    "max-w-full rounded-small bg-on-brand/12",
                    block,
                  )}
                />
              ))}
            </div>
          ),
        },
      ]}
    />
  );
}
