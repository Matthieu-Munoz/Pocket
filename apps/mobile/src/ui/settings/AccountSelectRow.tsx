import type { Id } from "@pocket/shared";
import { useState } from "react";
import { SelectMenu } from "../system/SelectMenu";
import { SETTINGS_COPY as C } from "./copy";
import { SettingsRow } from "./SettingsBlock";

export function AccountSelectRow({
  value,
  name,
  choices,
  disabled = false,
  onChange,
}: {
  value: Id | null;
  /** The current account's name (the row's value). */
  name: string;
  choices: readonly { value: Id; label: string }[];
  disabled?: boolean;
  onChange: (id: Id) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingsRow
      testID="settings-default-account"
      label={C.defaultAccount}
      value={name}
      disabled={disabled}
      disabledNote={C.onlineOnly}
      onPress={() => setOpen(true)}
      anchored={
        <SelectMenu
          open={open && !disabled}
          value={value}
          options={choices}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      }
    />
  );
}
