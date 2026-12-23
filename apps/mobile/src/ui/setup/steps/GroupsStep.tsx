// Step 4, _Groupes_ (setup.md § Step 4): check the groups that serve. The
// checkbox toggles; the edit button opens the group editor sheet to rename
// or recolour the group (kept in the list until _Continuer_ stores it).
// _Nouveau groupe_ adds one, checked. A group with lines stays checked and
// says why: _Utilisé par 2 lignes_ (audit S10).
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { PLAN_COPY } from "../../plan/copy";
import { GroupEditorSheet } from "../../plan/GroupEditorSheet";
import { type GroupLook, nextGroupColor } from "../../plan/group-style";
import { localApi as api } from "../../plan/pocket-store";
import { GroupAvatar } from "../../pocket/GroupAvatar";
import { Button } from "../../system/Button";
import { Checkbox } from "../../system/Checkbox";
import { IconButton } from "../../system/IconButton";
import { SETUP_COPY as C, usedByLines } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { type GroupItem, initialGroupItems } from "../steps";
import { saveGroupItems, withGroupIds } from "../writes";

export function GroupsStep() {
  const { data } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
  const [items, setItems] = useState(() =>
    initialGroupItems(data.groups, data.lines),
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
    await saveGroupItems(api, ready);
  };

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          continueDisabled={checked.length === 0}
          onContinue={() => void advance("continue", save)}
        />
      }
    >
      <View style={styles.list}>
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
                  onPress={() => setEditing({ key: item.key, look: item.look })}
                />
              </View>
            }
          />
        ))}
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
              setItems((all) => [
                ...all,
                {
                  key: `new-${all.length}-${look.name}`,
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
