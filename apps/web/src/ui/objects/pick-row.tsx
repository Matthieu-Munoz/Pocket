import { isValidElement, type ReactElement, type ReactNode } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

/**
 * One row of a sheet's or a form's picks (the locks' `.pick`, findings
 * ledger WS-03): its name in pencil, then a native field or select drawn
 * flat across the rest of the row, a rule above. A select gets the lock's
 * chevron in the third column. The whole row is the label, so a press
 * anywhere opens the control; focus underlines the row in the action ink.
 * `short`: the 54px name column of the account sheet (_De_, _Vers_).
 */
export function PickRow({
  label,
  children,
  short = false,
  className,
}: {
  label: ReactNode;
  /** One native `<input>` or `<select>`. */
  children: ReactElement;
  short?: boolean;
  className?: string;
}) {
  const select = isValidElement(children) && children.type === "select";
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: children is the one native input or select
    <label
      className={cx("obj-pick text-body-large", className)}
      data-short={short || undefined}
    >
      <span>{label}</span>
      {children}
      {select ? (
        <Icon name="expand_more" size={20} className="obj-pick-icon" />
      ) : null}
    </label>
  );
}

/** A list of pick rows, closed by the lock's rule (`.picks`). */
export function PickRows({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cx("obj-picks", className)}>{children}</div>;
}
