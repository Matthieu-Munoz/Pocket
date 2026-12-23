"use client";

import type { Tag } from "@pocket/shared";
import { useState } from "react";
import { PickRow } from "@/ui/objects/pick-row";
import { Chip } from "@/ui/system/chip";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { TextField } from "@/ui/system/text-field";

/** Recent tags offered as suggestion chips. */
const RECENT = 5;

/** Adds a tag unless one with the same name (any case) is there. */
export function addTag(tags: readonly string[], name: string): string[] {
  const clean = name.trim();
  if (clean === "") return [...tags];
  const key = clean.toLocaleLowerCase("fr-FR");
  if (tags.some((t) => t.toLocaleLowerCase("fr-FR") === key)) return [...tags];
  return [...tags, clean];
}

/**
 * _Étiquettes_ (pocket-components § Entry options): the chosen tags as input
 * chips, recent tags as suggestion chips, and a field to type a new one
 * (Enter or a comma adds it). `row`: the field is a pick row (Add's options
 * from medium, WT3), the chips under it.
 */
export function TagsField({
  id,
  tags,
  recent,
  errorText,
  readOnly,
  onChange,
  row = false,
  focusFirst = false,
}: {
  id: string;
  row?: boolean;
  /** The field a sheet focuses first (`data-sheet-focus`). */
  focusFirst?: boolean;
  tags: string[];
  /** Known tags, newest first. */
  recent: readonly Tag[];
  errorText?: string | null;
  readOnly?: boolean;
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState("");
  const chosen = new Set(tags.map((t) => t.toLocaleLowerCase("fr-FR")));
  const suggestions = recent
    .filter((t) => !chosen.has(t.name.toLocaleLowerCase("fr-FR")))
    .slice(0, RECENT);
  const commit = () => {
    if (text.trim() === "") return false;
    onChange(addTag(tags, text));
    setText("");
    return true;
  };
  const type = (value: string) => {
    if (value.endsWith(",")) {
      onChange(addTag(tags, value.slice(0, -1)));
      setText("");
    } else setText(value);
  };
  return (
    <div className="flex flex-col gap-2">
      {row ? (
        <>
          <PickRow label="Étiquettes">
            <input
              id={id}
              placeholder="Ajouter une étiquette"
              value={text}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              readOnly={readOnly}
              aria-invalid={errorText ? true : undefined}
              aria-describedby={errorText ? `${id}-error` : undefined}
              onChange={(event) => type(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && commit()) event.preventDefault();
              }}
              onBlur={commit}
            />
          </PickRow>
          <Reveal
            show={Boolean(errorText)}
            className="[--reveal-gap:--spacing(2)]"
          >
            <p id={`${id}-error`} className="text-body-small text-error">
              {errorText}
            </p>
          </Reveal>
        </>
      ) : (
        <TextField
          id={id}
          label="Étiquettes"
          hint="Ajouter une étiquette"
          value={text}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          readOnly={readOnly}
          errorText={errorText}
          data-sheet-focus={focusFirst || undefined}
          onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && commit()) event.preventDefault();
          }}
          onBlur={commit}
        />
      )}
      <Reveal
        show={tags.length > 0 || suggestions.length > 0}
        className="[--reveal-gap:--spacing(2)]"
      >
        <RowFades scope="" rows="[data-tags] > *">
          <div
            data-tags=""
            className={cx(
              "flex flex-wrap gap-2",
              // Under the row's value column, with the room the row ends on (FH-13).
              row && "pb-3 ps-29 max-slim:ps-25",
            )}
          >
            {tags.map((t) => (
              <Chip
                key={`tag-${t}`}
                pill
                selected
                disabled={readOnly}
                onRemove={() => onChange(tags.filter((x) => x !== t))}
              >
                {t}
              </Chip>
            ))}
            {suggestions.map((t) => (
              <Chip
                key={t.id}
                pill
                disabled={readOnly}
                onClick={() => onChange(addTag(tags, t.name))}
              >
                {t.name}
              </Chip>
            ))}
          </div>
        </RowFades>
      </Reveal>
    </div>
  );
}
