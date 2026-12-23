// Step 4, _Groupes_ (setup.md § Step 4): check the groups that serve. The
// checkbox toggles; the edit button opens the group editor sheet to rename
// or recolour the group. What is changed waits for _Continuer_, kept if the
// step is left before (SY-39).
// _Nouveau groupe_ adds one, checked. A group with lines stays checked and
// says why: _Utilisé par 2 lignes_ (audit S10).
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { noteOwnChange } from "../../own-change";
import { PLAN_COPY } from "../../plan/copy";
import { GroupEditorSheet } from "../../plan/GroupEditorSheet";
import { type GroupLook, nextGroupColor } from "../../plan/group-style";
import { localApi as api } from "../../plan/pocket-store";
import { GroupAvatar } from "../../pocket/GroupAvatar";
import { Button } from "../../system/Button";
import { Checkbox } from "../../system/Checkbox";
import { IconButton } from "../../system/IconButton";
import { RowMotion } from "../../system/RowMotion";
import { SETUP_COPY as C, usedByLines } from "../copy";
import { useSetupDraft } from "../drafts";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { type GroupItem, initialGroupItems, resumeGroupItems } from "../steps";
import { saveGroupItems, withGroupIds } from "../writes";

export function GroupsStep() {
  const { groups, lines } = useSetup().data;
  const { busy, advance, errorBox } = useSetupNav();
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
    await saveGroupItems(api, ready);
  };
  const saved = () => void setEdited(() => null);

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          missing={checked.length === 0 ? C.noGroup : null}
          onContinue={() => void advance("continue", save, saved)}
        />
      }
    >
      <View style={styles.list}>
        <RowMotion scope="groups">
          {items.map((item) => (
            <Checkbox
              key={item.key}
              label={item.look.name}
              checked={item.checked}
              disabled={item.usedBy > 0 || busy !== null}
              supportingText={
                item.usedBy > 0 ? usedByLines(item.usedBy) : undefined
              }
              onChange={(value) => update(item.key, { checked: value })}
              trailing={
                <View style={styles.trailing}>
                  <GroupAvatar group={item.look} size="row" />
                  <IconButton
                    icon="edit"
                    label={`${PLAN_COPY.editGroup}, ${item.look.name}`}
                    onPress={() =>
                      setEditing({ key: item.key, look: item.look })
                    }
                  />
                </View>
              }
            />
          ))}
        </RowMotion>
      </View>
      <View style={styles.textButton}>
        <Button
          variant="text"
          icon="add"
          label={C.newGroup}
          onPress={() =>
            setEditing({
              key: null,
              look: {
                name: "",
                icon: "cottage",
                color: nextGroupColor(checked.map((i) => i.look.color)),
              },
            })
          }
        />
      </View>
      {editing ? (
        <GroupEditorSheet
          isNew={editing.key === null}
          initial={editing.look}
          others={checked
            .filter((i) => i.key !== editing.key)
            .map((i) => i.look)}
          onClose={() => setEditing(null)}
          onSave={(look) => {
            if (editing.key) update(editing.key, { look });
            else {
              // Kept here until _Continuer_: no write says so.
              noteOwnChange();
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
              ]);
            }
          }}
        />
      ) : null}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: -space[4] },
  trailing: { flexDirection: "row", alignItems: "center", gap: space[1] },
  textButton: { alignItems: "flex-start", marginStart: -space[4] },
});
