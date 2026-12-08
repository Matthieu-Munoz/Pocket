// Multi-line notes (rebrand spec § Text fields): the same anatomy, taller,
// text from the top, the Enter key starting a new line.
import { size } from "@pocket/tokens";
import { TextField } from "./TextField";

export type NotesFieldProps = {
  label: string;
  optional?: boolean;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
  supportingText?: string | null;
  errorText?: string | null;
  testID?: string;
};

export function NotesField({
  label,
  optional,
  value,
  onChange,
  maxLength,
  placeholder,
  supportingText,
  errorText,
  testID,
}: NotesFieldProps) {
  return (
    <TextField
      label={label}
      optional={optional}
      value={value}
      onChangeText={onChange}
      maxLength={maxLength}
      placeholder={placeholder}
      supportingText={supportingText}
      errorText={errorText}
      multiline
      minHeight={size.textField * 2}
      testID={testID}
    />
  );
}
