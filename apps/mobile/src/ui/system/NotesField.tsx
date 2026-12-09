// Multi-line notes (pocket-controls § Text field family): the same anatomy,
// taller, text from the top, the Enter key starting a new line; it grows to
// 4 lines, then scrolls (the cap is TextField's, for every multi-line field).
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
  autoFocus?: boolean;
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
  autoFocus,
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
      autoFocus={autoFocus}
      multiline
      minHeight={size.textField * 2}
      testID={testID}
    />
  );
}
