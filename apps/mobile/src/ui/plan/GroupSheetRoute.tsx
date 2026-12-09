// `/plan/group/[id]` (plan.md § Routes: the group editor, a sheet): a
// transparent modal route holding the group editor sheet over Plan. `new`
// creates a group (id chosen once, so a retry never makes two); any other id
// edits that group. Online writes, then the cache is fetched again.
import { type Id, newId } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { api } from "@/data/api";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { PLAN_COPY as C } from "./copy";
import { createOrPatch } from "./create-or-patch";
import { GroupEditorSheet } from "./GroupEditorSheet";
import { groupWriteBody, newGroupLook } from "./plan-actions";
import { useOnline } from "./useOnline";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

export function GroupSheetRoute({ id }: { id: string }) {
  const { data } = useLocalData();
  const online = useOnline();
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
      disabledNote={online ? null : C.offlinePlan}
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
        await refresh().catch(() => {});
      }}
    />
  );
}
