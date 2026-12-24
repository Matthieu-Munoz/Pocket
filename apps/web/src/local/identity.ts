// The Pocket and device of the store this page has open. Every API call names
// them (`ApiClientOptions.getIdentity`): when the browser's session is now
// another account's, the server answers `wrong_pocket` and writes nothing,
// and `GET me` names another Pocket. Either way the store closes, its unsent
// changes kept (`TabStore.end`).
import {
  type ApiErrorBody,
  ERROR_MESSAGES,
  type FetchLike,
  type Id,
} from "@pocket/shared";

export type OpenIdentity = { pocketId: Id; deviceId: Id };

let open: { is: OpenIdentity; onOther: () => void } | null = null;

export const openIdentity = (): OpenIdentity | null => open?.is ?? null;

/** Names the open store until the returned function is called; `onOther` once the session is another's. */
export function nameOpenStore(
  is: OpenIdentity,
  onOther: () => void,
): () => void {
  const mine = { is, onOther };
  open = mine;
  return () => {
    if (open === mine) open = null;
  };
}

const REFUSED = JSON.stringify({
  error: { code: "wrong_pocket", message: ERROR_MESSAGES.wrong_pocket },
} satisfies ApiErrorBody);

/** Whether `text` (`GET me`) is of another Pocket, or another registered device, than `is`. */
function isOthers(text: string, is: OpenIdentity): boolean {
  try {
    const me = JSON.parse(text);
    const { deviceId } = me;
    return (
      me.pocket.id !== is.pocketId ||
      (typeof deviceId === "string" && deviceId !== is.deviceId)
    );
  } catch {
    return false;
  }
}

/** Closes the store on the first answer that isn't for it; the caller gets a refusal, never another account's `me`. */
export function watchIdentity(inner: FetchLike): FetchLike {
  return async (url, init) => {
    const asked = open;
    const res = await inner(url, init);
    const me = url === "/api/me" && res.ok;
    if (!asked || !(me || res.status === 409)) return res;
    const text = await res.text();
    const other = me
      ? isOthers(text, asked.is)
      : text.includes('"wrong_pocket"');
    if (other && open === asked) asked.onOther();
    return {
      status: other ? 409 : res.status,
      ok: other ? false : res.ok,
      headers: res.headers,
      text: async () => (other ? REFUSED : text),
    };
  };
}
