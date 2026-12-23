import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

/** A row to press in one of Add's sheets: 48px, the one chosen now checked. */
export const choiceRowClass = (selected: boolean) =>
  cx(
    "state-layer flex min-h-touch-target w-full cursor-pointer items-center gap-3 rounded-small pe-3 text-start max-narrow:flex-wrap max-narrow:gap-y-0 max-narrow:ps-3 text-body-large",
    selected
      ? "bg-secondary-container text-on-secondary-container"
      : "text-on-surface",
  );

/** The mark of the one chosen now, at the row's end. */
export function ChosenMark() {
  return <Icon name="check" size={20} />;
}

/** One of a sheet's few answers (_Aujourd’hui_, _Hier_, _Autre date…_): a press picks it. */
export function ChoiceButton({
  selected,
  children,
  ...button
}: {
  selected: boolean;
  children: ReactNode;
} & Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "disabled">) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(choiceRowClass(selected), "ps-3")}
      {...button}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {selected ? <ChosenMark /> : null}
    </button>
  );
}
