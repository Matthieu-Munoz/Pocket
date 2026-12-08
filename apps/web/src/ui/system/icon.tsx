import type { CSSProperties } from "react";
import { cx } from "./cx";
import type { IconName } from "./icon-names";

export type IconProps = {
  name: IconName;
  /** 24 default, 20 dense rows and the sidebar, 18 inline, 16 the switch thumb's check, 40 empty states. */
  size?: 16 | 18 | 20 | 24 | 40 | 48;
  /** FILL 1: the selected navigation item, active toggles, selected chips. */
  filled?: boolean;
  /** 400 default, 500 in the navigation bar, rail and sidebar. */
  weight?: 400 | 500;
  /** Accessible name when the icon carries meaning alone; decorative otherwise. */
  label?: string;
  className?: string;
};

/** A Material Symbols Rounded glyph (07-iconography). */
export function Icon({
  name,
  size = 24,
  filled = false,
  weight = 400,
  label,
  className,
}: IconProps) {
  const style = {
    "--icon-size": `${size / 16}rem`,
    "--icon-fill": filled ? 1 : 0,
    "--icon-weight": weight,
    // The font's opsz axis starts at 20; 16 and 18 px icons use the 20 cut.
    "--icon-optical-size": Math.max(20, size),
  } as CSSProperties;
  return (
    <span
      className={cx("icon", className)}
      style={style}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {name}
    </span>
  );
}
