"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import { type GroupLook, nextGroupColor } from "@/ui/plan/group-style";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { IconButton } from "@/ui/system/icon-button";
import { type GroupItem, initialGroupItems } from "../setup-steps";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/** Step 4, _Groupes_: check the groups that serve; rename or recolor any. */
export function GroupsStep(props: StepData) {
  const { busy, advance } = useSetupNav("groups");
  const [items, setItems] = useState(() =>
    initialGroupItems(props.groups, props.lines),
  );
  const [editing, setEditing] = useState<{
    key: string | null;
    look: GroupLook;
  } | null>(null);
  const checked = items.filter((i) => i.checked);

  const update = (key: string, patch: Partial<GroupItem>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const save = async () => {
    let order = 0;
    for (const item of items) {
      const { existing, look } = item;
      if (item.checked) {
        const sortOrder = order++;
        if (!existing) {
          await api.groupsCreate({ body: { ...look, sortOrder } });
        } else if (
          existing.name !== look.name ||
          existing.icon !== look.icon ||
          existing.color !== look.color ||
          existing.sortOrder !== sortOrder
        ) {
          await api.groupsPatch({
            params: { id: existing.id },
            body: { ...look, sortOrder },
          });
        }
      } else if (existing && !item.locked) {
        await api.groupsDelete({ params: { id: existing.id } });
      }
    }
  };

  return (
    <>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.key}>
            <Checkbox
              checked={item.checked}
              disabled={item.locked}
              onChange={(value) => update(item.key, { checked: value })}
              label={
                <span className="flex items-center gap-3">
                  <GroupAvatar
                    color={item.look.color}
                    icon={item.look.icon}
                    size="dense"
                  />
                  <span className="truncate">{item.look.name}</span>
                </span>
              }
              trailing={
                <IconButton
                  icon="edit"
                  label={`Modifier ${item.look.name}`}
                  onClick={() => setEditing({ key: item.key, look: item.look })}
                />
              }
            />
          </li>
        ))}
      </ul>
      <Button
        variant="text"
        icon="add"
        className="mt-2 self-start"
        onClick={() =>
          setEditing({
            key: null,
            look: {
              name: "",
              icon: "cottage",
              color: nextGroupColor(checked.map((i) => i.look.color)),
            },
          })
        }
      >
        Nouveau groupe
      </Button>

      <GroupEditorDialog
        open={editing !== null}
        initial={
          editing?.look ?? { name: "", icon: "cottage", color: "ardoise" }
        }
        onClose={() => setEditing(null)}
        onSave={(look) => {
          if (editing?.key) update(editing.key, { look });
          else {
            setItems((all) => [
              ...all,
              {
                key: `new-${all.length}-${look.name}`,
                existing: null,
                look,
                checked: true,
                locked: false,
              },
            ]);
          }
          setEditing(null);
        }}
      />

      <StepButtons
        step="groups"
        busy={busy}
        continueDisabled={checked.length === 0}
        onContinue={() => void advance("continue", save)}
      />
    </>
  );
}
