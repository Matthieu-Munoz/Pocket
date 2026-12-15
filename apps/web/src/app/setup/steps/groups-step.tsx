"use client";

import { useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import { type GroupLook, nextGroupColor } from "@/ui/plan/group-style";
import { useStoreWriter } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { type GroupItem, initialGroupItems } from "../setup-steps";
import { saveGroupItems, withGroupIds } from "../setup-writes";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/**
 * Step 4, _Groupes_: check the groups that serve; the name opens the group
 * editor to rename or recolor it, only the checkbox toggles (setup.md §
 * Step 4).
 */
export function GroupsStep(props: StepData) {
  const { busy, advance, errorBox } = useSetupNav("groups");
  const store = useStoreWriter();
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
    // Ids first, kept in state: a retry after a failure reuses them.
    const ready = withGroupIds(items);
    setItems(ready);
    await saveGroupItems(store, ready);
  };

  return (
    <>
      {errorBox}
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.key}>
            <Checkbox
              checked={item.checked}
              disabled={item.locked}
              onChange={(value) => update(item.key, { checked: value })}
              className="max-[18.75rem]:gap-1 max-[18.75rem]:[&>label]:gap-2 max-[18.75rem]:[&>label]:px-0 [&>label]:flex-none"
              label={
                <span className="flex items-center">
                  <GroupAvatar
                    color={item.look.color}
                    icon={item.look.icon}
                    size="dense"
                  />
                  <span className="sr-only">{item.look.name}</span>
                </span>
              }
              trailing={
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="state-layer -ms-4 flex min-h-12 min-w-0 flex-1 items-center rounded-medium px-4 max-[18.75rem]:ms-0 max-[18.75rem]:px-0 max-[18.75rem]:text-body-medium text-start text-body-large text-on-surface outline-none focus-visible:outline-2 focus-visible:outline-primary"
                  onClick={() => setEditing({ key: item.key, look: item.look })}
                >
                  <span className="truncate max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal">
                    {item.look.name}
                  </span>
                </button>
              }
            />
          </li>
        ))}
      </ul>
      <Button
        variant="text"
        tone="muted"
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
        isNew={editing?.key === null}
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
                id: null,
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
