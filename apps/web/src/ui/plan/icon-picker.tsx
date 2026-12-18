"use client";

import { GROUP_ICON_THEMES, groupIconLabel } from "@pocket/shared";
import { useId } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";

/**
 * The curated group icons as a grid of radio buttons, a row per theme
 * (07-iconography § Group icons), 48px cells named in French from
 * @pocket/shared (R15). The selected cell is `secondaryContainer` with a
 * check badge (patterns § Pickers, Icon).
 *
 * A line's picker (D14.6) leads with `inherit`, its group's icon, chosen
 * while the line has none of its own (`value` null): picking it calls
 * `onInherit`.
 */
export function IconPicker({
  legend,
  value,
  onChange,
  inherit,
  onInherit,
  disabled = false,
}: {
  legend: string;
  value: IconName | null;
  onChange: (icon: IconName) => void;
  /** A line's: its group's icon, and the words for that choice. */
  inherit?: { icon: string; label: string };
  onInherit?: () => void;
  /** Read-only while the form saves. */
  disabled?: boolean;
}) {
  const name = useId();
  const cell = (
    key: string,
    icon: string,
    label: string,
    selected: boolean,
    choose: () => void,
    /** Shown beside the icon (the line's _Celle du groupe_). */
    text?: string,
  ) => (
    <label
      key={key}
      title={label}
      className={cx(
        "state-layer relative inline-flex h-12 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2",
        text ? "gap-2 ps-3 pe-4 text-label-large" : "w-12",
        selected
          ? "bg-secondary-container text-on-secondary-container has-[:focus-visible]:outline-on-secondary-container"
          : "text-on-surface-variant has-[:focus-visible]:outline-primary",
      )}
    >
      <input
        type="radio"
        name={name}
        value={key}
        aria-label={label}
        checked={selected}
        onChange={() => {
          if (!disabled) choose();
        }}
        className="sr-only"
      />
      <Icon name={icon as IconName} filled={selected} />
      {text ? <span aria-hidden>{text}</span> : null}
      {selected ? (
        <span
          aria-hidden
          className="absolute end-0 top-0 grid size-5 place-items-center rounded-full bg-on-secondary-container text-secondary-container"
        >
          <Icon name="check" size={16} />
        </span>
      ) : null}
    </label>
  );
  return (
    <fieldset>
      <legend className="mb-2 text-title-small text-on-surface-variant">
        {legend}
      </legend>
      <div className="flex flex-col gap-2">
        {inherit ? (
          <div className="flex flex-wrap">
            {cell(
              "",
              inherit.icon,
              `${inherit.label}, ${groupIconLabel(inherit.icon)}`,
              value === null,
              () => onInherit?.(),
              inherit.label,
            )}
          </div>
        ) : null}
        {GROUP_ICON_THEMES.map((theme) => (
          <div key={theme.theme} className="flex flex-wrap">
            {theme.icons.map((icon) =>
              cell(icon, icon, groupIconLabel(icon), value === icon, () =>
                onChange(icon),
              ),
            )}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
