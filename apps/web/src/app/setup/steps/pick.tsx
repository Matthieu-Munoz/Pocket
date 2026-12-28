import type { ReactNode } from "react";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";

/** What can still be added, one tap each (onboarding design § Setup): the prototype's dashed choices. */
export function Picks({ children }: { children: ReactNode }) {
  return <div className="mt-3.5 flex flex-wrap gap-2">{children}</div>;
}

export function Pick({
  id,
  icon,
  sheet = false,
  onClick,
  children,
}: {
  id: string;
  icon: IconName;
  /** It opens a sheet; otherwise it adds at once. */
  sheet?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-haspopup={sheet ? "dialog" : undefined}
      className="state-layer flex min-h-11 items-center gap-2 rounded-small border-(length:--spacing-stroke-object) border-pencil-line border-dashed ps-2.5 pe-3.5 text-start text-object-label text-on-surface font-medium! motion-safe:active:translate-y-0.5"
      onClick={onClick}
    >
      <Icon name={icon} size={20} className="text-pencil" />
      {children}
    </button>
  );
}
