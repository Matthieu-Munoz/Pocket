// What a keys action that failed says: the server's own words when it
// answered, else _Disponible en ligne_.
import { ApiError, KEYS_COPY as C } from "@pocket/shared";

export function keysErrorNote(error: unknown): string {
  return error instanceof ApiError && error.status !== 0
    ? error.message
    : C.online;
}
