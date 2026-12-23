"use client";
// Plan's dialogs (WP-19: out of app/(app)/plan/plan-screen.tsx, unchanged):
// the group editor, _Archiver le groupe_'s and _Supprimer la ligne_'s asks
// from `usePlanActions`, and the screen's unsaved-changes ask.
import type { IsoDate, MonthInput, MonthKey } from "@pocket/shared";
import type { FormData } from "@/ui/accounts/dialogs";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { GroupEditorDialog } from "./group-editor";
import { moveSheet, placeDialog, useLate } from "./late-dialog";
import {
  archiveGroupTitle,
  deleteLineBody,
  deleteLineTitle,
} from "./plan-copy";
import type { PlanActions } from "./use-plan-actions";

export function PlanDialogs({
  actions,
  input,
  current,
  today,
  places,
  where,
  leaving,
  onStay,
  onLeave,
}: {
  actions: PlanActions;
  /** The shown month's figures, for what can give to a line. */
  input: MonthInput;
  current: MonthKey;
  today: IsoDate;
  /** What Comptes' forms read, for a pot or an account made from a picker. */
  places: FormData;
  /** The month, the line and the pane shown. */
  where: string;
  /** Unsaved changes asked about before leaving. */
  leaving: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const {
    groupEditor,
    otherGroups,
    setGroupEditor,
    saveGroup,
    archiveAsk,
    setArchiveAsk,
    archiveGroup,
    deleteAsk,
    setDeleteAsk,
    archiveLine,
    deleteLine,
    moveAsk,
    setMoveAsk,
    askMoveAgain,
    takeFrom,
    placeAsk,
    setPlaceAsk,
  } = actions;
  const move = useLate(moveSheet, {
    ask: moveAsk,
    setAsk: setMoveAsk,
    where,
    again: askMoveAgain,
  });
  const place = useLate(placeDialog, {
    ask: placeAsk,
    setAsk: setPlaceAsk,
    where,
    again: setPlaceAsk,
  });
  const archived = Boolean(deleteAsk?.line.archivedAt);
  return (
    <>
      <GroupEditorDialog
        open={groupEditor !== null}
        isNew={groupEditor?.group === null}
        initial={
          groupEditor?.look ?? { name: "", icon: "cottage", color: "ardoise" }
        }
        others={otherGroups}
        onClose={() => setGroupEditor(null)}
        onSave={saveGroup}
      />

      <Dialog
        open={archiveAsk !== null}
        alert
        onClose={() => setArchiveAsk(null)}
        title={
          archiveAsk
            ? archiveGroupTitle(archiveAsk.group.name, archiveAsk.lines)
            : ""
        }
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              onClick={() => setArchiveAsk(null)}
            >
              Annuler
            </Button>
            <Button
              variant="text"
              onClick={() => {
                const group = archiveAsk?.group;
                setArchiveAsk(null);
                if (group) void archiveGroup(group, true);
              }}
            >
              Archiver
            </Button>
          </>
        }
      />

      <Dialog
        open={deleteAsk !== null}
        alert
        onClose={() => setDeleteAsk(null)}
        title={deleteAsk ? deleteLineTitle(deleteAsk.line.name) : ""}
        actions={
          <>
            {archived ? null : (
              <Button
                variant="text"
                autoFocus
                onClick={() => {
                  const line = deleteAsk?.line;
                  setDeleteAsk(null);
                  if (line) void archiveLine(line);
                }}
              >
                Archiver
              </Button>
            )}
            <Button
              variant="text"
              destructive
              onClick={() => {
                const ask = deleteAsk;
                setDeleteAsk(null);
                if (ask) void deleteLine(ask.line, false, ask.after);
              }}
            >
              Supprimer
            </Button>
            <Button
              variant="text"
              autoFocus={archived}
              onClick={() => setDeleteAsk(null)}
            >
              Annuler
            </Button>
          </>
        }
      >
        {/* An archived line may have none: the question says it all. */}
        {deleteAsk?.count ? deleteLineBody(deleteAsk.count, archived) : null}
      </Dialog>

      {move ? (
        <move.MoveSheet
          ask={moveAsk}
          input={input}
          current={current}
          today={today}
          onClose={() => setMoveAsk(null)}
          onMove={takeFrom}
        />
      ) : null}
      {place ? (
        <place.PlaceDialog
          ask={placeAsk}
          data={places}
          onClose={() => setPlaceAsk(null)}
        />
      ) : null}

      <DiscardDialog open={leaving} onContinue={onStay} onDiscard={onLeave} />
    </>
  );
}
