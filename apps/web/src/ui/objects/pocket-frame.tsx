import type { ReactNode } from "react";
import { cx } from "@/ui/system/cx";

/** `future`: outlined in pencil; `past`: the night pocket. */
export type PocketLook = "current" | "future" | "past";

type Frame = {
  look?: PocketLook;
  slips?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** The shared mouth and front. A single page needs no drag or paging handlers. */
export function PocketFrame({
  look = "current",
  slips,
  className,
  children,
}: Frame) {
  return (
    <div className={cx("obj-pocket", className)}>
      {slips}
      <div className="obj-front" data-look={look}>
        {children}
      </div>
    </div>
  );
}

export function SinglePocket({
  children,
  line,
  ...frame
}: Frame & { line?: ReactNode }) {
  return (
    <PocketFrame {...frame}>
      {children}
      {line ? (
        <div className="-mb-9.5 flex min-h-11 items-center justify-center px-12 text-center text-body-medium">
          {line}
        </div>
      ) : (
        <DotsRoom />
      )}
    </PocketFrame>
  );
}

/**
 * Where the dots would be (D16.2): a pocket without them keeps their room,
 * so its last row stays as far from the arc as on a pocket with pages.
 */
export function DotsRoom() {
  return <div aria-hidden data-dots-room="" className="-mb-9.5 h-11" />;
}
