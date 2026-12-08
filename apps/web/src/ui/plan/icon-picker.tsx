"use client";

import type { GroupColor } from "@pocket/shared";
import { useId } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { GROUP_COLOR_CLASSES, GROUP_ICON_THEMES } from "./group-style";

/**
 * The curated group icons as a grid of radio buttons, grouped by theme
 * (07-iconography § Group icons); 48px cells, the selected one on the
 * group's color.
 */
export function IconPicker({
  legend,
  value,
  onChange,
  color,
}: {
  legend: string;
  value: IconName;
  onChange: (icon: IconName) => void;
  color: GroupColor;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-title-small text-on-surface-variant">
        {legend}
      </legend>
      <div className="flex flex-col gap-2">
        {GROUP_ICON_THEMES.map((theme) => (
          <div key={theme.icons[0]} className="flex flex-wrap">
            {theme.icons.map((icon) => {
              const selected = value === icon;
              return (
                <label
                  key={icon}
                  title={icon}
                  className={cx(
                    "state-layer inline-flex size-12 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary",
                    selected
                      ? cx(
                          GROUP_COLOR_CLASSES[color].container,
                          GROUP_COLOR_CLASSES[color].onContainer,
                        )
                      : "text-on-surface-variant",
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    value={icon}
                    aria-label={icon}
                    checked={selected}
                    onChange={() => onChange(icon)}
                    className="sr-only"
                  />
                  <Icon name={icon} filled={selected} />
                </label>
              );
            })}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
