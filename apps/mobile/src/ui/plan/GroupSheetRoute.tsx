// `/plan/group/[id]` (plan.md § Routes: the group editor, a sheet): a
// transparent modal route holding the group editor sheet over Plan. `new`
// creates a group (id chosen once, so a retry never makes two); any other id
// edits that group. Its writes are commands on the local store (Task RMP1).
// A sync while it is open keeps it as it opened (ledger Y11, `groupSheetStart`).
import { type Id, newId } from "@pocket/shared";
import { useEffect, useState } from "react";
import { deviceToday } from "@/data/today";
import { haptic } from "../system/haptics";
import { createOrPatch } from "./create-or-patch";
import { GroupEditorSheet } from "./GroupEditorSheet";
import type { GroupLook } from "./group-style";
import { groupSheetStart, groupWriteBody } from "./plan-actions";
import { localApi as api, usePocketData } from "./pocket-store";
import { backFromEditor, usePlanExit } from "./use-editor-exit";

export function GroupSheetRoute({ id }: { id: string }) {
  const { exit } = usePlanExit();
  const { data } = usePocketData(deviceToday());
  const [groupId] = useState<Id>(newId);
  const [opened, setOpened] = useState<GroupLook | null>(null);
  const group =
    id === "new" ? null : (data?.groups.find((g) => g.id === id) ?? null);
  const missing = data !== null && id !== "new" && group === null;
  useEffect(() => {
    if (missing) exit(backFromEditor);
  }, [missing, exit]);
  if (!data || missing) return null;
  const initial = groupSheetStart(opened, group, data.groups);
  if (opened === null) setOpened(initial);
  return (
    <GroupEditorSheet
      isNew={group == null}
      initial={initial}
      others={data.groups.filter(
        // Not itself: a new group is in the store before the sheet has left.
        (g) => g.archivedAt === null && g.id !== (group?.id ?? groupId),
      )}
      onClose={() => exit(backFromEditor)}
      onSave={async (look) => {
        if (group) {
          await api.groupsPatch({
            params: { id: group.id },
            body: { name: look.name, icon: look.icon, color: look.color },
          });
        } else {
          const body = groupWriteBody(look, data.groups);
          await createOrPatch({
            id: groupId,
            list: async () => (await api.groupsList()).groups,
            create: () => api.groupsCreate({ body: { id: groupId, ...body } }),
            patch: () =>
              api.groupsPatch({
                params: { id: groupId },
                body: { name: body.name, icon: body.icon, color: body.color },
              }),
          });
        }
        haptic("confirm");
      }}
    />
  );
}
