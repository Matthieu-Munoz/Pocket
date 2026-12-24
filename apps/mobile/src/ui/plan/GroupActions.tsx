import type { Group, Line } from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { haptic } from "../system/haptics";
import type { MenuItem } from "../system/OverflowMenu";
import { useSnackbar } from "../system/snackbar";
import { PLAN_COPY } from "./copy";
import { groupArchiveAsk, groupDeletable } from "./plan-actions";
import { archiveGroupTitle } from "./plan-copy";
import { PLAN_MENU_COPY } from "./plan-menu-copy";
import { localApi as api } from "./pocket-store";
import { writeErrorMessage } from "./useOnline";
export const openGroup = (id: string) =>
  router.push({ pathname: "/plan/group/[id]", params: { id } });

// Empty and not-due groups remain manageable from Groupes.
export function useGroupActions(
  lines: Line[],
  move?: (g: Group) => MenuItem[],
  /** Around an archive: the editor of one of its lines leaves with it. */
  leaving: (work: () => Promise<void>) => Promise<void> = (work) => work(),
) {
  const snackbar = useSnackbar();
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  const refused = (error: unknown) => {
    haptic("reject");
    snackbar.show({ message: writeErrorMessage(error) });
  };
  /** `asked`: the dialog confirmed it, so nothing offers to undo it too. */
  const archiveGroup = async (group: Group, asked: boolean) => {
    const params = { id: group.id };
    try {
      await leaving(async () => {
        await api.groupsArchive({ params });
      });
      if (asked) {
        haptic("confirm");
        return;
      }
      snackbar.show({
        message: PLAN_MENU_COPY.groupArchived,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api.groupsUnarchive({ params }).catch(refused);
          },
        },
      });
    } catch (error) {
      refused(error);
    }
  };
  const deleteGroup = async (group: Group) => {
    // Its lines first: said when pressed, as on the web.
    if (!groupDeletable(group.id, lines)) {
      haptic("reject");
      snackbar.show({ message: PLAN_MENU_COPY.groupHasLines });
      return;
    }
    try {
      await api.groupsDelete({ params: { id: group.id } });
      snackbar.show({
        message: PLAN_COPY.groupDeleted,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .groupsCreate({
                body: {
                  id: group.id,
                  name: group.name,
                  icon: group.icon,
                  color: group.color,
                  sortOrder: group.sortOrder,
                },
              })
              .catch(refused);
          },
        },
      });
    } catch (error) {
      refused(error);
    }
  };
  const archiveGroupAsking = (group: Group) => {
    // With active lines, the dialog first; with none, archived directly.
    const ask = groupArchiveAsk(group, lines);
    if (ask) setArchiveAsk(ask);
    else void archiveGroup(group, false);
  };
  const groupMenu = (group: Group): MenuItem[][] => {
    return [
      [
        {
          label: PLAN_COPY.editGroup,
          onPress: () => openGroup(group.id),
        },
        {
          label: PLAN_COPY.addLine,
          onPress: () =>
            router.push({
              pathname: "/plan/line/[id]",
              params: { id: "new", group: group.id },
            }),
        },
        ...(move?.(group) ?? []),
        {
          label: PLAN_COPY.archiveGroup,
          onPress: () => archiveGroupAsking(group),
        },
      ],
      [
        {
          label: PLAN_COPY.remove,
          danger: true,
          onPress: () => void deleteGroup(group),
        },
      ],
    ];
  };
  const dialog = archiveAsk ? (
    <ConfirmDialog
      title={archiveGroupTitle(archiveAsk.group.name, archiveAsk.lines)}
      confirm={PLAN_COPY.archive}
      cancel={PLAN_COPY.cancel}
      onConfirm={() => {
        const ask = archiveAsk;
        setArchiveAsk(null);
        void archiveGroup(ask.group, true);
      }}
      onClose={() => setArchiveAsk(null)}
    />
  ) : null;
  return { dialog, groupMenu, archiveGroupAsking };
}
