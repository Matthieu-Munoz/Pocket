"use client";

import {
  type KeyboardEvent,
  type Ref,
  useId,
  useImperativeHandle,
  useRef,
} from "react";
import { cx } from "./cx";
import { FieldFrame } from "./field-frame";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";

export type SearchFieldProps = {
  /** _Rechercher une opération_: the placeholder, and the field's name. */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  className?: string;
  /**
   * The field drives a list under it (APG combobox, list autocomplete): its
   * listbox's id and the highlighted option's (`aria-activedescendant`).
   */
  combobox?: { listId: string; activeId: string | null };
  /** Runs before the field's own keys (Escape): `preventDefault` takes the key. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: Ref<HTMLInputElement | null>;
  readOnly?: boolean;
  /** `header`: 48px, beside a header's keys (the Activité lock's `.find`). */
  size?: "standard" | "header";
  /** No supporting row under the pill (a search in a header). */
  hideSupporting?: boolean;
};

/**
 * Search: the field anatomy as a pill, the `search` icon first and _Effacer_
 * at the end while there is text (rebrand § Text fields; 09-content), in a
 * search landmark. `Escape` clears, then blurs. As a combobox it drives the
 * list under it (Add's _C’était quoi ?_).
 */
export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  onClear,
  className,
  combobox,
  onKeyDown,
  inputRef,
  readOnly,
  size = "standard",
  hideSupporting = false,
}: SearchFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(inputRef, () => input.current as HTMLInputElement, []);
  return (
    <search className={cx("block w-full", className)}>
      <FieldFrame
        id={id}
        label={label}
        error={false}
        hideLabel
        shape="pill"
        height={size}
        hideSupporting={hideSupporting}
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
          placeholder={placeholder ?? label}
          value={value}
          readOnly={readOnly}
          {...(combobox
            ? {
                role: "combobox",
                "aria-expanded": true,
                "aria-autocomplete": "list" as const,
                "aria-controls": combobox.listId,
                "aria-activedescendant": combobox.activeId ?? undefined,
                autoComplete: "off",
              }
            : {})}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented || event.key !== "Escape") return;
            event.preventDefault();
            if (value) onClear();
            else event.currentTarget.blur();
          }}
          className="min-w-0 flex-1 self-stretch bg-transparent px-3 text-body-large text-on-surface caret-primary outline-none placeholder:text-on-surface-variant max-narrow:placeholder:text-transparent [&::-webkit-search-cancel-button]:hidden"
        />
      </FieldFrame>
    </search>
  );
}
