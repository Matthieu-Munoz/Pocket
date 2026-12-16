"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { useSnackbar } from "@/ui/system/snackbar";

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
    <NavigationShell {...shell} onTest={() => void test()}>
      {children}
      {loaded && opening > 0 ? <loaded.Test opening={opening} /> : null}
    </NavigationShell>
  );
}
