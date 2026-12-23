"use client";

import { useState } from "react";
import { useRecordRevision } from "@/local/react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import { type GroupLook, nextGroupColor } from "@/ui/plan/group-style";
import { useStoreWriter } from "@/ui/plan/local-data";
import { ownChange } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { RowFades } from "@/ui/system/row-fades";
import { useSetupDraft } from "../setup-draft";
import {
  type GroupItem,
  initialGroupItems,
  resumeGroupItems,
  usedByLines,
} from "../setup-steps";
import { saveGroupItems, withGroupIds } from "../setup-writes";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

/**
 * Step 4, _Groupes_: check the groups that serve; the name opens the group
 * editor to rename or recolor it, only the checkbox toggles (setup.md §
 * Step 4). A group with lines stays ticked and says why (audit S10). What
 * is changed here waits for _Continuer_, kept if the step is left before.
 */
export function GroupsStep(props: StepData) {
  const { busy, advance, errorBox } = useSetupNav("groups");
  const store = useStoreWriter();
  const revision = useRecordRevision();
  const { groups, lines } = props;
  const [edited, setEdited] = useSetupDraft("groups");
  const listOf = (now: readonly GroupItem[] | null) =>
    now
      ? resumeGroupItems(now, groups, lines)
      : initialGroupItems(groups, lines);
  const items = listOf(edited);
  const [editing, setEditing] = useState<{
    key: string | null;
    look: GroupLook;
  } | null>(null);
  const checked = items.filter((i) => i.checked);

  const update = (key: string, patch: Partial<GroupItem>) =>
    setEdited((now) =>
      listOf(now).map((i) => (i.key === key ? { ...i, ...patch } : i)),
    );

  const save = async () => {
    // Ids first, kept in the draft until the next step is stored: a retry
    // after a failure, there included, reuses them.
    const ready = setEdited((now) => withGroupIds(listOf(now)));
    await saveGroupItems(store, ready);
  };
  const saved = () => void setEdited(() => null);

  return (
    <>
      {errorBox}
      {/* Saving gives new groups their stored keys: the same rows, still. */}
      <RowFades scope="groups" rows="[data-row]" own={busy === null}>
        <ul className="-mx-4 flex flex-col">
          {items.map((item) => {
            const reason = item.usedBy > 0 ? usedByLines(item.usedBy) : null;
            return (
              <li key={item.key} data-row="">
                <Checkbox
                  checked={item.checked}
                  disabled={reason !== null}
                  onChange={(value) => update(item.key, { checked: value })}
                  className="max-narrow:gap-1 max-narrow:[&>label]:gap-2 max-narrow:[&>label]:px-0 [&>label]:flex-none"
                  label={
                    <span className="flex items-center">
                      <GroupAvatar
                        color={item.look.color}
                        icon={item.look.icon}
                        size="dense"
                      />
                      <span className="sr-only">
                        {reason
                          ? `${item.look.name}, ${reason}`
                          : item.look.name}
                      </span>
                    </span>
                  }
                  trailing={
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="state-layer -ms-4 flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center rounded-medium px-4 max-narrow:ms-0 max-narrow:px-0 max-narrow:text-body-medium text-start text-body-large text-on-surface"
                      onClick={() =>
                        setEditing({ key: item.key, look: item.look })
                      }
                    >
                      <span className="max-w-full truncate max-compact-small:wrap-break-word max-compact-small:whitespace-normal">
                        {item.look.name}
                      </span>
                      {reason ? (
                        <span
                          aria-hidden
                          className="text-body-medium text-on-surface-variant"
                        >
                          {reason}
                        </span>
                      ) : null}
                    </button>
                  }
                />
              </li>
            );
          })}
        </ul>
      </RowFades>
      <Button
        variant="text"
        tone="muted"
        icon="add"
        flush="start"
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
        others={checked
          .filter((i) => i.key !== editing?.key)
          .map((i) => i.look)}
        onClose={() => setEditing(null)}
        onSave={(look) => {
          if (editing?.key) update(editing.key, { look });
          else {
            // Kept here until _Continuer_, and the person's own all the same.
            void ownChange(
              async () =>
                setEdited((now) => [
                  ...listOf(now),
                  {
                    key: `new-${listOf(now).length}-${look.name}`,
                    id: null,
                    existing: null,
                    look,
                    checked: true,
                    usedBy: 0,
                  },
                ]),
              revision,
            );
          }
          setEditing(null);
        }}
      />

      <StepButtons
        step="groups"
        busy={busy}
        missing={checked.length === 0 ? "Coche ceux qui te servent." : null}
        onContinue={() => void advance("continue", save, saved)}
      />
    </>
  );
}
