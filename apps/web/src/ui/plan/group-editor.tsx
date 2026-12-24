"use client";

import {
  type ColorUser,
  colorUsedBy,
  colorUseNote,
  type GroupColor,
  groupColorUsers,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { Reveal } from "@/ui/system/reveal";
import { TextField } from "@/ui/system/text-field";
import { GroupAvatar } from "./group-avatar";
import {
  GROUP_COLOR_CLASSES,
  GROUP_COLOR_LABELS,
  GROUP_COLOR_ORDER,
  type GroupLook,
} from "./group-style";
import { IconPicker } from "./icon-picker";

/** The dialog's title is its trigger's label (R17). */
export function groupEditorTitle(isNew: boolean): string {
  return isNew ? "Nouveau groupe" : "Modifier le groupe";
}

/**
 * The group editor (plan.md § Group editor): a dialog on web titled with its
 * trigger's label, _Nom_, _Icône_ and _Couleur_, the avatar previewed live;
 * a color `others` already use shows their icon and says who; _Annuler_ and
 * the filled _Enregistrer_. `onSave` stores the values (or keeps them, in
 * setup); when it throws, the message shows at the top of the form with
 * _Réessayer_ and the values stay (R13). Escape and _Annuler_ ask before
 * dropping changes.
 */
export function GroupEditorDialog({
  open,
  isNew,
  initial,
  others,
  onClose,
  onSave,
}: {
  open: boolean;
  isNew: boolean;
  initial: GroupLook;
  /** The other live groups, to mark the colors they have. */
  others: readonly ColorUser[];
  onClose: () => void;
  onSave: (look: GroupLook) => Promise<void> | void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={groupEditorTitle(isNew)} form>
      {open ? (
        <GroupEditorForm
          initial={initial}
          others={others}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Dialog>
  );
}

function GroupEditorForm({
  initial,
  others,
  onClose,
  onSave,
}: {
  initial: GroupLook;
  others: readonly ColorUser[];
  onClose: () => void;
  onSave: (look: GroupLook) => Promise<void> | void;
}) {
  const formId = useId();
  const nameId = `${formId}-name`;
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState<IconName>(initial.icon);
  const [color, setColor] = useState<GroupColor>(initial.color);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const invalid = useInvalidSubmit();

  const users = groupColorUsers(others);
  const note = colorUseNote(users, color);
  const dirty =
    name !== initial.name || icon !== initial.icon || color !== initial.color;
  const close = () => (dirty ? setConfirmLeave(true) : onClose());
  useLeaveGuard(dirty && !saving);
  useDialogGuard(formRef, dirty && !saving, () => setConfirmLeave(true));

  const save = async () => {
    if (saving) return;
    setFormError(null);
    if (name.trim() === "") {
      setNameError(SCHEMA_MESSAGES.groupName);
      invalid.report([nameId]);
      return;
    }
    setSaving(true);
    try {
      await onSave({ name: name.trim(), icon, color });
    } catch (error) {
      setFormError(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      id={formId}
      noValidate
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={formError} onRetry={() => void save()} />
      {invalid.region}
      <GroupAvatar color={color} icon={icon} className="self-start" />
      <TextField
        id={nameId}
        label="Nom"
        value={name}
        autoComplete="off"
        readOnly={saving}
        data-autofocus={initial.name === "" || undefined}
        errorText={nameError}
        onChange={(event) => {
          setName(event.target.value);
          if (nameError && event.target.value.trim() !== "") setNameError(null);
        }}
      />
      <IconPicker
        legend="Icône"
        value={icon}
        onChange={setIcon}
        disabled={saving}
      />
      <fieldset>
        <legend className="mb-2 text-title-small text-on-surface-variant">
          Couleur
        </legend>
        <div className="grid grid-cols-2 gap-1 medium:grid-cols-3">
          {GROUP_COLOR_ORDER.map((c) => {
            const taken = users[c];
            const [holder] = taken ?? [];
            const mark = color === c ? "check" : (holder?.icon as IconName);
            return (
              <label
                key={c}
                className="state-layer flex min-h-12 cursor-pointer items-center gap-3 rounded-medium px-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary"
              >
                <input
                  type="radio"
                  name={`${formId}-color`}
                  value={c}
                  checked={color === c}
                  onChange={() => {
                    if (!saving) setColor(c);
                  }}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  data-taken={taken ? "" : undefined}
                  className={cx(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-full",
                    GROUP_COLOR_CLASSES[c].fill,
                    GROUP_COLOR_CLASSES[c].onFill,
                    color === c && "outline-2 outline-on-surface",
                  )}
                >
                  {mark ? <Icon name={mark} size={18} /> : null}
                </span>
                <span className="text-body-large">
                  {GROUP_COLOR_LABELS[c]}
                  {taken ? (
                    <span className="sr-only">, {colorUsedBy(taken)}</span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </div>
        <Reveal show={Boolean(note)} swap={note ?? undefined}>
          <p className="mt-2 text-body-small text-on-surface-variant">{note}</p>
        </Reveal>
      </fieldset>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="text" onClick={close}>
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          Enregistrer
        </Button>
      </div>
      <DiscardDialog
        open={confirmLeave}
        onContinue={() => setConfirmLeave(false)}
        onDiscard={() => {
          setConfirmLeave(false);
          onClose();
        }}
      />
    </form>
  );
}
