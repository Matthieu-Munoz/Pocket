// The search field (rebrand spec § Text fields: search is a pill): `search`
// at the start, _Effacer_ at the end once there's text. The label is the
// input's name and its placeholder (_Rechercher une opération_).
import { size } from "@pocket/tokens";
import { COPY } from "../copy";
import { useTheme } from "../theme";
import { Fade } from "./Fade";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { TextField } from "./TextField";

export type SearchFieldProps = {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmit?: (value: string) => void;
  /** Focus on mount (a search view opened from its icon). */
  autoFocus?: boolean;
  testID?: string;
};

export function SearchField({
  label,
  placeholder,
  value,
  onChange,
  onClear,
  onSubmit,
  autoFocus,
  testID,
}: SearchFieldProps) {
  const { colors } = useTheme();
  return (
    <TextField
      label={label}
      hideLabel
      placeholder={placeholder ?? label}
      shape="pill"
      value={value}
      onChangeText={onChange}
      onSubmit={onSubmit}
      returnKeyType="search"
      autoFocus={autoFocus}
      testID={testID}
      leading={
        <Icon name="search" size={size.icon} color={colors.onSurfaceVariant} />
      }
      trailing={
        <Fade shown={value !== ""}>
          <IconButton icon="close" label={COPY.field.clear} onPress={onClear} />
        </Fade>
      }
      inputProps={{ autoCorrect: false, autoCapitalize: "none" }}
    />
  );
}
