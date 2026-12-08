"use client";

import type { Tag } from "@pocket/shared";
import { useState } from "react";
import { Chip } from "@/ui/system/chip";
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
 * (Enter or a comma adds it).
 */
export function TagsField({
  id,
  tags,
  recent,
  errorText,
  readOnly,
  onChange,
}: {
  id: string;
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
  return (
    <div className="flex flex-col gap-2">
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
        onChange={(event) => {
          const value = event.target.value;
          if (value.endsWith(",")) {
            onChange(addTag(tags, value.slice(0, -1)));
            setText("");
          } else setText(value);
        }}
        onKeyDown={(event) => {
          // Enter adds the typed tag; with nothing typed it saves the form.
          if (event.key === "Enter" && commit()) event.preventDefault();
        }}
        onBlur={commit}
      />
      {tags.length > 0 || suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <Chip
              key={`tag-${t}`}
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
              disabled={readOnly}
              onClick={() => onChange(addTag(tags, t.name))}
            >
              {t.name}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}
