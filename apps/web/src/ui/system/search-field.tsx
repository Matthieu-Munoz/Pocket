"use client";

import { useId, useRef } from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";

export type SearchFieldProps = {
  /** _Rechercher une opération_: the placeholder, and the field's name. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  className?: string;
};

/**
 * Search: the field anatomy as a pill, the `search` icon first and _Effacer_
 * at the end while there is text (rebrand § Text fields; 09-content), in a
 * search landmark. `Escape` clears, then blurs.
 */
export function SearchField({
  label,
  value,
  onChange,
  onClear,
  className,
}: SearchFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <search className={cx("block w-full", className)}>
      <FieldFrame
        id={id}
        label={label}
        error={false}
        hideLabel
        shape="pill"
        trailing={
          value ? (
            <IconButton
              icon="close"
              label="Effacer"
              onClick={() => {
                onClear();
                input.current?.focus();
              }}
            />
          ) : null
        }
      >
        <Icon name="search" className="ms-4 text-on-surface-variant" />
        <input
          ref={input}
          id={id}
          type="search"
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            if (value) onClear();
            else event.currentTarget.blur();
          }}
          className="min-w-0 flex-1 self-stretch bg-transparent px-3 text-body-large text-on-surface caret-primary outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden"
        />
      </FieldFrame>
    </search>
  );
}
