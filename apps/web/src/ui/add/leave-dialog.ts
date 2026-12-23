import { webSpring } from "@/ui/system/web-motion";

type Navigates = EventTarget | undefined;

/**
 * Add's way out over a page (06-motion § Containers). It fades while it is
 * still the page's modal, with nothing in it to press: a closed dialog lets
 * the next press through to the page, and WebKit draws it no more. Then it
 * closes, and `done` may give the page its URL back; `elsewhere` when the
 * history has moved meanwhile (Back pressed as it left), so there is no step
 * left to take. Driven here from the first frame to the last: what plays on a
 * copy when the URL changes first finds it closed and faded, and plays nothing.
 */
export function leaveDialog(
  dialog: HTMLDialogElement,
  done: (elsewhere: boolean) => void,
): void {
  const page = window.location.pathname;
  const navigation = (window as { navigation?: Navigates }).navigation;
  let elsewhere = false;
  let ended = false;
  // Named before the URL changes, where the Navigation API is there.
  const onNavigate = (event: Event) => {
    const to = (event as Event & { destination?: { url: string } }).destination;
    if (to && new URL(to.url).pathname !== page) elsewhere = true;
  };
  const onPop = () => {
    elsewhere = true;
  };
  const end = () => {
    if (ended) return;
    ended = true;
    navigation?.removeEventListener("navigate", onNavigate);
    window.removeEventListener("popstate", onPop);
    dialog.removeEventListener("close", end);
    if (dialog.open) dialog.close();
    done(elsewhere);
  };
  navigation?.addEventListener("navigate", onNavigate);
  window.addEventListener("popstate", onPop);
  // Closed under it: Escape pressed twice, its route hidden.
  dialog.addEventListener("close", end);
  dialog.inert = true;
  dialog.dataset.leaving = "";
  const time: KeyframeAnimationOptions = {
    ...webSpring("exit"),
    fill: "forwards",
  };
  const plays = [undefined, "::backdrop"].map((pseudoElement) =>
    dialog.animate([{}, { opacity: 0 }], { ...time, pseudoElement }),
  );
  void Promise.allSettled(plays.map((play) => play.finished)).then(end);
}
