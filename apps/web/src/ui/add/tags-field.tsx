"use client";

import { type Tag, tagSuggestions } from "@pocket/shared";
import { type KeyboardEvent, useState } from "react";
import { PickRow } from "@/ui/objects/pick-row";
import { Chip } from "@/ui/system/chip";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { RowFades } from "@/ui/system/row-fades";
import { TextField } from "@/ui/system/text-field";

/** Tags offered as suggestion chips, the recent ones or those typed. */
const SUGGESTED = 5;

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
 * chips, suggestion chips (the recent tags; once typing, every tag that holds
 * it, LG-23), and a field to type a new one (Enter or a comma adds it,
 * Backspace in it empty takes the last one off). `row`: the field is a pick row (Add's options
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
  const suggestions = tagSuggestions(
    recent.map((t) => t.name),
    tags,
    text,
    SUGGESTED,
  );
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
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && commit()) event.preventDefault();
    // Held down, it stops at the empty field.
    if (event.key !== "Backspace" || event.repeat || readOnly) return;
    if (text === "" && tags.length > 0) onChange(tags.slice(0, -1));
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only listens for the focus leaving the field and its chips
    <div
      className="flex flex-col gap-2"
      // Left for good, what was typed is a tag; going to a suggestion, that
      // one takes its place.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) commit();
      }}
    >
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
              onKeyDown={onKeyDown}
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
          onKeyDown={onKeyDown}
        />
      )}
      <Reveal
        show={tags.length > 0 || suggestions.length > 0}
        className="[--reveal-gap:--spacing(2)]"
      >
        <RowFades scope="" rows="[data-tags] > *">
          {/* biome-ignore lint/a11y/noStaticElementInteractions: keeps the field's focus; the chips are the buttons */}
          <div
            data-tags=""
            // A press here leaves the field its focus, and what it holds.
            onMouseDown={(event) => event.preventDefault()}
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
                key={t}
                pill
                disabled={readOnly}
                onClick={() => {
                  onChange(addTag(tags, t));
                  setText("");
                }}
              >
                {t}
              </Chip>
            ))}
          </div>
        </RowFades>
      </Reveal>
    </div>
  );
}
