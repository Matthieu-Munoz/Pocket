// A tag's menu in Activité: the tag held among the search's ideas (or
// TalkBack's _Plus d’actions_), or the ⋮ beside a search that names it. The
// items and words are the shared `TAG_MENU`; _Renommer_ opens a sheet,
// _Supprimer_ is done at once, and each answers with _Annuler_. Mounted
// while it is open.
import {
  ApiError,
  type CommandInput,
  ERROR_MESSAGES,
  TAG_MENU,
  TAG_MENU_COPY,
  type Tag,
  type TagAction,
  tagNameSchema,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { writes } from "../home/writes";
import { settle } from "../settle";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import type { SymbolName } from "../system/Icon";
import { OverflowMenu } from "../system/OverflowMenu";
import { useSnackbar } from "../system/snackbar";
import { TextField } from "../system/TextField";
import { ACTIVITY_COPY as C } from "./copy";

type Undo = Omit<Extract<CommandInput, { type: "tag.undo" }>, "type">;

const ICONS: Record<TagAction, SymbolName> = {
  rename: "edit",
  delete: "delete",
};
const reason = (error: unknown) =>
  error instanceof ApiError ? error.message : ERROR_MESSAGES.network;

export function TagMenu({
  tag,
  anchor,
  onChanged,
  onClose,
}: {
  tag: Tag;
  anchor: StyleProp<ViewStyle>;
  /**
   * The name the tag had, and the one it has now: null once deleted. An
   * _Annuler_ calls it too, the other way round. It may come once this menu
   * is gone: it must read the screen as it is then.
   */
  onChanged: (was: string, name: string | null) => void;
  onClose: () => void;
}) {
  const snackbar = useSnackbar();
  const [open, show] = useState<"menu" | "rename" | null>("menu");
  // The menu closes, then its item is pressed: only what is left closed goes.
  useEffect(() => {
    if (open === null) onClose();
  }, [open, onClose]);
  const failed = (error: unknown) => {
    haptic("reject");
    snackbar.show({ message: reason(error) });
  };
  const said = (message: string, undo: Undo | null, now: string) => {
    haptic("confirm");
    snackbar.show({
      message,
      action: undo
        ? {
            label: C.undo,
            onPress: () =>
              settle(writes.run<"tag.undo">({ type: "tag.undo", ...undo }), {
                failed,
                done: ({ result }) => onChanged(now, result.name),
              }),
          }
        : undefined,
    });
  };
  if (open === null) return null;
  if (open === "rename")
    return (
      <RenameSheet
        name={tag.name}
        onClose={onClose}
        onSave={async (name) => {
          const { result } = await writes.run<"tag.rename">({
            type: "tag.rename",
            id: tag.id,
            body: { name },
          });
          onChanged(tag.name, result.tag.name);
          said(TAG_MENU_COPY.renamed, result.undo, result.tag.name);
        }}
      />
    );
  return (
    <OverflowMenu
      open
      onClose={() => show(null)}
      anchor={anchor}
      groups={[
        TAG_MENU.map(({ kind, label }) => ({
          label,
          icon: ICONS[kind],
          danger: kind === "delete",
          onPress: () => {
            if (kind === "rename") {
              show("rename");
              return;
            }
            settle(
              writes.run<"tag.delete">({ type: "tag.delete", id: tag.id }),
              {
                failed,
                done: ({ result }) => {
                  onChanged(tag.name, null);
                  said(TAG_MENU_COPY.deleted, result.undo, tag.name);
                },
              },
            );
          },
        })),
      ]}
    />
  );
}

function RenameSheet({
  name: start,
  onClose,
  onSave,
}: {
  name: string;
  onClose: () => void;
  onSave(name: string): Promise<void>;
}) {
  const [name, setName] = useState(start);
  const [wrong, setWrong] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lastClose = useRef<() => void>(() => {});
  const dirty = name.trim() !== start;
  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setFailed(null);
    const read = tagNameSchema.safeParse(name);
    if (!read.success) {
      haptic("reject");
      setWrong(
        name.trim() === ""
          ? TAG_MENU_COPY.nameMissing
          : (read.error.issues[0]?.message ?? null),
      );
      return;
    }
    if (!dirty) {
      close();
      return;
    }
    setSaving(true);
    try {
      await onSave(read.data);
      close();
    } catch (error) {
      haptic("reject");
      setFailed(reason(error));
      setSaving(false);
    }
  };
  return (
    <FormSheet
      title={TAG_MENU_COPY.rename}
      dirty={dirty}
      saving={saving}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={C.editor.save}
          loading={saving}
          onPress={() => void save(close)}
        />
      )}
    >
      <FormError
        message={failed}
        gap={space[4]}
        onRetry={() => void save(lastClose.current)}
      />
      <TextField
        label={C.editor.name}
        value={name}
        autoFocus
        readOnly={saving}
        errorText={wrong}
        onChangeText={(next) => {
          setName(next);
          setWrong(null);
        }}
      />
    </FormSheet>
  );
}
