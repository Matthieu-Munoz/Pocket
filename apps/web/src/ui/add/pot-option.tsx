"use client";

import type { Id } from "@pocket/shared";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape } from "@/ui/system/pocket-shape";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import { Switch } from "@/ui/system/switch";
import { type PotChoice, potOptionLabel } from "./draft";

/** Pots carry no colour yet: their avatar sits on the Épargne group's fill (as the pot tile's). */
const POT_TONE = "mimosa" as const;

/**
 * Add's _Payé avec une poche…_ (add.md § Entry options; patterns § Paid from
 * a pot): a switch, then the pot select listing each pot with what it can
 * still cover, an empty one disabled with _La poche est vide_. Set, the
 * switch reads _Payé avec la poche Voyage_ beside the pot's pocket avatar.
 * `locked`: an edit whose transfer is done can't change its pot.
 */
export function PotOption({
  choices,
  value,
  locked,
  readOnly,
  onChange,
}: {
  choices: readonly PotChoice[];
  value: Id | null;
  locked: boolean;
  readOnly: boolean;
  onChange: (potId: Id | null) => void;
}) {
  const chosen = choices.find((c) => c.pot.id === value) ?? null;
  const firstUsable = choices.find((c) => !c.empty) ?? null;
  const disabled = locked || (value === null && firstUsable === null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <Reveal fade show swap={chosen?.pot.id ?? "none"} className="shrink-0">
          {chosen ? (
            <PocketShape
              tone={POT_TONE}
              topRadius={8}
              depth={10}
              className="grid size-avatar shrink-0 place-items-center"
            >
              <Icon name={chosen.pot.icon as IconName} />
            </PocketShape>
          ) : (
            <Icon
              name="savings"
              className="block! shrink-0 text-on-surface-variant"
              size={24}
            />
          )}
        </Reveal>
        <Switch
          label={potOptionLabel(chosen?.pot.name ?? null)}
          checked={value !== null}
          disabled={disabled}
          className="flex-1"
          onChange={(on) => {
            if (readOnly) return;
            onChange(on ? (firstUsable?.pot.id ?? null) : null);
          }}
        />
      </div>
      <Reveal show={value !== null} className="[--reveal-gap:--spacing(2)]">
        <Select
          label="Poche"
          options={choices.map((c) => ({
            value: c.pot.id,
            label: c.label,
            // The pot already chosen stays selectable even once empty.
            disabled: c.empty && c.pot.id !== value,
          }))}
          value={value ?? ""}
          disabled={locked}
          readOnly={readOnly}
          onChange={(event) => onChange((event.target.value || null) as Id)}
        />
      </Reveal>
    </div>
  );
}
