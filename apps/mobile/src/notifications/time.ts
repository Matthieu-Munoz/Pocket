// A reminder's time (_20:30_, Paris wall time) to and from Expo UI's
// time picker, which reads and answers an instant in the phone's own zone:
// only the hour and the minute pass between them.

/** The picker's `initialDate` for `time`: today at that hour, the phone's zone. */
export function pickerInitial(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/** _07:05_ from the picker's answer. */
export function timeFromPicker(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
