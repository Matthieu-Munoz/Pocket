// What the restore screen says, and where (backup.md § States): a file that
// isn't a backup under step 1, words that don't open it under the fields,
// anything else (the phone couldn't be registered: offline) on the page.
import { percentText, readFileHeader } from "@pocket/shared";
import { BackupError } from "./backup-file";
import { SAFETY_COPY as C } from "./copy";

export type RestoreNote = { at: "file" | "words" | "page"; text: string };

export function restoreNote(error: unknown): RestoreNote {
  if (error instanceof BackupError) {
    // Another account's Pocket: no words can open it here, so it is said
    // with the file, as a file that isn't a backup of this Pocket.
    return error.kind === "wrongWords"
      ? { at: "words", text: C.wrongWords }
      : { at: "file", text: C.notBackup };
  }
  return { at: "page", text: C.online };
}

/** A picked file whose header isn't a Pocket backup's: said under step 1 at once. */
export function pickedFileNote(bytes: Uint8Array): string | null {
  try {
    readFileHeader(bytes);
    return null;
  } catch {
    return C.notBackup;
  }
}

/** _Restauration… 42 %_ */
export const restoringText = (fraction: number): string =>
  `${C.restoring} ${percentText(fraction)}`;
