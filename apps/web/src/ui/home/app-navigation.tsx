"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { useSnackbar } from "@/ui/system/snackbar";

const loadAdd = () => import("../add/add-on-store").then((m) => m.AddOnStore);
type Entry = Awaited<ReturnType<typeof loadAdd>>;

const load = () => import("./purchase-test").then((m) => m.PurchaseTest);
type Test = Awaited<ReturnType<typeof load>>;

/**
 * The app's navigation with _Tester un achat_ behind Add, on every screen
 * (home.md § Testing a purchase). Its sheet and the two forms it fills in are
 * fetched once the page is idle: no page waits for them, and they are there
 * offline.
 */
export function AppNavigation({
  children,
  ...shell
}: Omit<ComponentProps<typeof NavigationShell>, "onAdd" | "onTest">) {
  const snackbar = useSnackbar();
  const [loaded, setLoaded] = useState<{ Test: Test } | null>(null);
  const [entry, setEntry] = useState<{ Add: Entry } | null>(null);
  const [localAdd, setLocalAdd] = useState(false);
  // Retain the code independently of the route cache. The normal Add
  // dialog still owns focus, discard, persistence and router.back().
  useEffect(() => {
    let active = true;
    const restore = () => setLocalAdd(window.history.state?.pocketAdd === true);
    window.addEventListener("popstate", restore);
    void loadAdd().then(
      (Add) => {
        if (active) setEntry({ Add });
      },
      () => {},
    );
    return () => {
      active = false;
      window.removeEventListener("popstate", restore);
    };
  }, []);
  const openLocal = () => {
    if (!entry || localAdd) return;
    window.history.pushState({ pocketAdd: true }, "", "/add");
    setLocalAdd(true);
  };
  /** Each opening is a new test. */
  const [opening, setOpening] = useState(0);

  useEffect(() => {
    const fetched = () =>
      void load().then(
        (Test) => setLoaded({ Test }),
        // Asked for again by the button.
        () => {},
      );
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(fetched, 2000);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(fetched, { timeout: 5000 });
    return () => cancelIdleCallback(idle);
  }, []);

  const test = async () => {
    try {
      const Test = loaded?.Test ?? (await load());
      setLoaded({ Test });
      setOpening((n) => n + 1);
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  return (
    <NavigationShell
      {...shell}
      onAdd={entry ? openLocal : undefined}
      onTest={() => void test()}
    >
      {children}
      {entry && localAdd ? (
        <entry.Add
          editId={undefined}
          params={{}}
          container="dialog"
          formKey="offline"
        />
      ) : null}
      {loaded && opening > 0 ? <loaded.Test opening={opening} /> : null}
    </NavigationShell>
  );
}
