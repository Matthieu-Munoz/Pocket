// A line's own icon (D14.6, plan.md § Line editor): under _Plus d’options_,
// an _Icône_ row that says what the line shows, _Celle du groupe_ or the
// icon's name, and opens a form sheet (D31) with _Celle du groupe_ first,
// drawn with the group's icon, then the curated grid (IconGrid). The pick
// stays in the sheet until _Choisir_; the form saves it with the line.
import { groupIconLabel } from "@pocket/shared";
import { useState } from "react";
import { FieldRow } from "../system/FieldRow";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { PLAN_COPY as C } from "./copy";
import { IconGrid } from "./IconGrid";

export function LineIconField({
  value,
  groupIcon,
  name = "",
  disabled = false,
  onChange,
}: {
  /** The line's own icon, or null for its group's. */
  value: string | null;
  groupIcon: string;
  /** The line's name, under the sheet's title. */
  name?: string;
  disabled?: boolean;
  onChange: (icon: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FieldRow
        label={C.icon}
        value={value === null ? C.groupIcon : groupIconLabel(value)}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <LineIconSheet
          name={name}
          value={value}
          groupIcon={groupIcon}
          onChoose={onChange}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function LineIconSheet({
  name,
  value,
  groupIcon,
  onChoose,
  onClose,
}: {
  name: string;
  value: string | null;
  groupIcon: string;
  onChoose: (icon: string | null) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(value);
  return (
    <FormSheet
      title={C.icon}
      subtitle={name.trim() === "" ? undefined : name}
      dirty={picked !== value}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={C.choose}
          onPress={() => {
            onChoose(picked);
            close();
          }}
        />
      )}
    >
      <IconGrid
        legend={C.icon}
        heading={false}
        value={picked}
        onChange={setPicked}
        inherit={{
          icon: groupIcon,
          label: C.groupIcon,
          onPress: () => setPicked(null),
        }}
      />
    </FormSheet>
  );
}
