// `/plan/group/[id]` (plan.md § Routes: the group editor, a sheet): a
// transparent modal route holding the group editor sheet over Plan. `new`
// creates a group (id chosen once, so a retry never makes two); any other id
// edits that group. Its writes are commands on the local store (Task RMP1).
import { type Id, newId } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { deviceToday } from "@/data/today";
import { createOrPatch } from "./create-or-patch";
import { GroupEditorSheet } from "./GroupEditorSheet";
import { groupWriteBody, newGroupLook } from "./plan-actions";
import { localApi as api, usePocketData } from "./pocket-store";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

export function GroupSheetRoute({ id }: { id: string }) {
  const { data } = usePocketData(deviceToday());
  const [groupId] = useState<Id>(newId);
  const group =
    id === "new" ? null : (data?.groups.find((g) => g.id === id) ?? null);
  const missing = data !== null && id !== "new" && group === null;
  useEffect(() => {
    if (missing) close();
  }, [missing]);
  if (!data || missing) return null;
  const initial = group
    ? { name: group.name, icon: group.icon, color: group.color }
    : newGroupLook(data.groups);
  return (
    <GroupEditorSheet
      isNew={group == null}
      initial={initial}
      onClose={close}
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
      }}
    />
  );
}
