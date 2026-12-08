"use client";

import type { GroupColor } from "@pocket/shared";
import { useId, useState } from "react";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { TextField } from "@/ui/system/text-field";
import { GroupAvatar } from "./group-avatar";
import {
  GROUP_COLOR_CLASSES,
  GROUP_COLOR_LABELS,
  GROUP_COLOR_ORDER,
  type GroupLook,
} from "./group-style";
import { IconPicker } from "./icon-picker";

/**
 * The group editor (plan.md § Group editor): a dialog on web with _Nom_,
 * _Icône_ and _Couleur_, the avatar previewed live; _Annuler_ and the filled
 * _Enregistrer_. It only returns the values: the caller saves them.
 */
export function GroupEditorDialog({
  open,
  initial,
  onClose,
  onSave,
  saving = false,
}: {
  open: boolean;
  initial: GroupLook;
  onClose: () => void;
  onSave: (look: GroupLook) => void;
  saving?: boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Groupe" form>
      {open ? (
        <GroupEditorForm
          initial={initial}
          onCancel={onClose}
          onSave={onSave}
          saving={saving}
        />
      ) : null}
    </Dialog>
  );
}

function GroupEditorForm({
  initial,
  onCancel,
  onSave,
  saving,
}: {
  initial: GroupLook;
  onCancel: () => void;
  onSave: (look: GroupLook) => void;
  saving: boolean;
}) {
  const formId = useId();
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState<IconName>(initial.icon);
  const [color, setColor] = useState<GroupColor>(initial.color);
  const [missingName, setMissingName] = useState(false);

  return (
    <form
      id={formId}
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "") {
          setMissingName(true);
          event.currentTarget.querySelector("input")?.focus();
          return;
        }
        onSave({ name: name.trim(), icon, color });
      }}
    >
      <GroupAvatar color={color} icon={icon} className="self-start" />
      <TextField
        label="Nom"
        value={name}
        autoComplete="off"
        aria-invalid={missingName || undefined}
        onChange={(event) => {
          setName(event.target.value);
          if (event.target.value.trim() !== "") setMissingName(false);
        }}
      />
      <IconPicker
        legend="Icône"
        value={icon}
        onChange={setIcon}
        color={color}
      />
      <fieldset>
        <legend className="mb-2 text-title-small text-on-surface-variant">
          Couleur
        </legend>
        <div className="grid grid-cols-2 gap-1 min-[480px]:grid-cols-3">
          {GROUP_COLOR_ORDER.map((c) => (
            <label
              key={c}
              className="state-layer flex min-h-12 cursor-pointer items-center gap-3 rounded-medium px-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary"
            >
              <input
                type="radio"
                name={`${formId}-color`}
                value={c}
                checked={color === c}
                onChange={() => setColor(c)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cx(
                  "inline-flex size-8 shrink-0 items-center justify-center rounded-full",
                  GROUP_COLOR_CLASSES[c].container,
                  GROUP_COLOR_CLASSES[c].onContainer,
                  color === c && "outline-2 outline-on-surface",
                )}
              >
                {color === c ? <Icon name="check" size={18} /> : null}
              </span>
              <span className="text-body-large">{GROUP_COLOR_LABELS[c]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" writes loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
