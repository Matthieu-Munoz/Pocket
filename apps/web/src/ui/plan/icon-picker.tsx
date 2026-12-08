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
 */
export function IconPicker({
  legend,
  value,
  onChange,
  disabled = false,
}: {
  legend: string;
  value: IconName;
  onChange: (icon: IconName) => void;
  /** Read-only while the form saves. */
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-title-small text-on-surface-variant">
        {legend}
      </legend>
      <div className="flex flex-col gap-2">
        {GROUP_ICON_THEMES.map((theme) => (
          <div key={theme.theme} className="flex flex-wrap">
            {theme.icons.map((icon) => {
              const selected = value === icon;
              const label = groupIconLabel(icon);
              return (
                <label
                  key={icon}
                  title={label}
                  className={cx(
                    "state-layer relative inline-flex size-12 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2",
                    selected
                      ? "bg-secondary-container text-on-secondary-container has-[:focus-visible]:outline-on-secondary-container"
                      : "text-on-surface-variant has-[:focus-visible]:outline-primary",
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    value={icon}
                    aria-label={label}
                    checked={selected}
                    onChange={() => {
                      if (!disabled) onChange(icon);
                    }}
                    className="sr-only"
                  />
                  <Icon name={icon} filled={selected} />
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
            })}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
