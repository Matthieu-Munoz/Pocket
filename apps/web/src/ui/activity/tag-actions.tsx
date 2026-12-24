"use client";

import {
  type CommandInput,
  TAG_MENU_COPY,
  tagNameSchema,
} from "@pocket/shared";
import { useEffect, useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreWriter } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import {
  FormError,
  useDialogGuard,
  useInvalidSubmit,
} from "@/ui/system/form-feedback";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import type { TagAsk, TagChanged } from "./tag-menu";

type Undo = Omit<Extract<CommandInput, { type: "tag.undo" }>, "type">;

/** A tag's rename form, and its delete: at once, with _Annuler_. */
export function TagActions({
  ask,
  onChanged,
}: {
  ask: TagAsk;
  onChanged: TagChanged;
}) {
  const { run } = useStoreWriter();
  const snackbar = useSnackbar();
  const [renaming, setRenaming] = useState<TagAsk | null>(null);
  const said = (message: string, undo: Undo | null, now: string) =>
    snackbar.show(
      message,
      undo
        ? {
            label: "Annuler",
            onAction: () =>
              void run<"tag.undo">({ type: "tag.undo", ...undo }).then(
                (back) => onChanged(now, back.name),
                (error: unknown) => snackbar.show(apiErrorMessage(error)),
              ),
          }
        : undefined,
    );
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per press
  useEffect(() => {
    if (ask.action === "rename") {
      setRenaming(ask);
      return;
    }
    run<"tag.delete">({ type: "tag.delete", id: ask.tag.id }).then(
      ({ undo }) => {
        onChanged(ask.tag.name, null);
        said(TAG_MENU_COPY.deleted, undo, ask.tag.name);
      },
      (error: unknown) => snackbar.show(apiErrorMessage(error)),
    );
  }, [ask]);
  const close = () => setRenaming(null);
  return (
    <Dialog
      open={renaming !== null}
      onClose={close}
      title={TAG_MENU_COPY.rename}
      form
    >
      {renaming ? (
        <RenameForm
          key={renaming.tag.id}
          name={renaming.tag.name}
          onClose={close}
          onSave={async (name) => {
            const { tag, undo } = await run<"tag.rename">({
              type: "tag.rename",
              id: renaming.tag.id,
              body: { name },
            });
            close();
            onChanged(renaming.tag.name, tag.name);
            said(TAG_MENU_COPY.renamed, undo, tag.name);
          }}
        />
      ) : null}
    </Dialog>
  );
}

function RenameForm({
  name: start,
  onClose,
  onSave,
}: {
  name: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(start);
  const [wrong, setWrong] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const invalid = useInvalidSubmit();
  const dirty = name.trim() !== start;
  useLeaveGuard(dirty && !saving);
  useDialogGuard(form, dirty && !saving, () => setAsking(true));
  const save = async () => {
    if (saving) return;
    setFailed(null);
    const read = tagNameSchema.safeParse(name);
    if (!read.success) {
      setWrong(
        name.trim() === ""
          ? TAG_MENU_COPY.nameMissing
          : (read.error.issues[0]?.message ?? null),
      );
      invalid.report([id]);
      return;
    }
    if (!dirty) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await onSave(read.data);
    } catch (error) {
      setFailed(apiErrorMessage(error));
      setSaving(false);
    }
  };
  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4 text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FormError message={failed} onRetry={() => void save()} />
      {invalid.region}
      <TextField
        id={id}
        label="Nom"
        value={name}
        autoComplete="off"
        autoFocus
        readOnly={saving}
        errorText={wrong}
        onChange={(event) => {
          setName(event.target.value);
          setWrong(null);
        }}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="text"
          onClick={() => (dirty ? setAsking(true) : onClose())}
        >
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          Enregistrer
        </Button>
      </div>
      <DiscardDialog
        open={asking}
        onContinue={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          onClose();
        }}
      />
    </form>
  );
}
