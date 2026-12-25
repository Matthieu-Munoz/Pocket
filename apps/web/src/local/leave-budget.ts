// Where a page goes once its store closed under it (`TabStore.end`): the
// sign-in page after a sign-out in another tab; the app from its start when
// the browser's session is now another account's, whose page then opens its
// own store. A full load either way: nothing of the budget stays in memory.
import { SIGN_IN_PATH } from "@/app/connexion/next-path";
import { disownEntries } from "@/ui/pocket/entry";
import { dropPlace } from "@/ui/pocket/return-place";
import { forgetLastRows } from "@/ui/settings/last-rows-item";
import type { TabEnd } from "./tabs";

const AGAIN = "pocket.reopened";
const APART_MS = 10_000;

export function leaveBudget(
  why: TabEnd,
  win: Pick<Window, "location" | "sessionStorage" | "setTimeout"> = window,
): void {
  if (why === "signedOut") {
    // Nothing to come back to for whoever signs in next in this tab.
    disownEntries();
    dropPlace(() => win.sessionStorage);
    forgetLastRows();
    win.location.replace(SIGN_IN_PATH);
    return;
  }
  // Opened again a moment ago for the same reason: not in a loop.
  let wait = 0;
  try {
    const last = Number(win.sessionStorage.getItem(AGAIN) ?? 0);
    if (Date.now() - last < APART_MS) wait = APART_MS;
    win.sessionStorage.setItem(AGAIN, String(Date.now() + wait));
  } catch {
    // Storage refused: the page opens again all the same.
  }
  if (wait === 0) win.location.replace("/");
  else win.setTimeout(() => win.location.replace("/"), wait);
}
