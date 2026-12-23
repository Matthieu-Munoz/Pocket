"use client";

import { OBJECTS_COPY } from "@pocket/shared";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentProps, useEffect, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { LeavingDialog } from "@/ui/system/leaving-dialog";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { useSnackbar } from "@/ui/system/snackbar";

const loadAdd = () => import("../add/add-on-store").then((m) => m.AddOnStore);
type Entry = Awaited<ReturnType<typeof loadAdd>>;

const load = () => import("./purchase-test").then((m) => m.PurchaseTest);
type Test = Awaited<ReturnType<typeof load>>;

const INCOME = "/add?type=income";
const TRANSFER = "/add?type=transfer";

/** Once the page is idle; returns what cancels it. */
function whenIdle(run: () => void): () => void {
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(run, 2000);
    return () => clearTimeout(timer);
  }
  const idle = requestIdleCallback(run, { timeout: 5000 });
  return () => cancelIdleCallback(idle);
}

/**
 * The app's navigation with what a hold on Add offers, on every screen:
 * _Revenu_ and _Virement_ open Add on that type, _Tester un achat_ opens its
 * sheet (home.md § Testing a purchase). The sheet and the two forms it fills
 * in are fetched once the page is idle: no page waits for them, and they are
 * there offline.
 */
export function AppNavigation({
  children,
  ...shell
}: Omit<ComponentProps<typeof NavigationShell>, "onAdd" | "offers">) {
  const snackbar = useSnackbar();
  const router = useRouter();
  const pathname = usePathname();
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

  useEffect(
    () =>
      whenIdle(
        () =>
          void load().then(
            (Test) => setLoaded({ Test }),
            // Asked for again by the button.
            () => {},
          ),
      ),
    [],
  );

  // Add's own prefetch holds `/add` only: with a query it is another route to
  // the router, so these two are asked for too, and Add opens on them offline.
  // Per page: the dialog is prefetched as seen from the page it opens over.
  useEffect(() => {
    if (pathname === "/add") return;
    return whenIdle(() => {
      for (const href of [INCOME, TRANSFER]) {
        router.prefetch(href, { kind: "full" });
      }
    });
  }, [pathname, router]);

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
      offers={[
        {
          id: "add-income",
          label: OBJECTS_COPY.addIncome,
          icon: "payments",
          leaves: true,
          onChoose: () => router.push(INCOME),
        },
        {
          id: "add-transfer",
          label: OBJECTS_COPY.addTransfer,
          icon: "swap_horiz",
          leaves: true,
          onChoose: () => router.push(TRANSFER),
        },
        {
          id: "test-purchase",
          label: OBJECTS_COPY.test,
          icon: "shopping_bag",
          onChoose: () => void test(),
        },
      ]}
    >
      {children}
      {entry && localAdd ? (
        <LeavingDialog>
          <entry.Add
            editId={undefined}
            params={{}}
            container="dialog"
            formKey="offline"
          />
        </LeavingDialog>
      ) : null}
      {loaded && opening > 0 ? <loaded.Test opening={opening} /> : null}
    </NavigationShell>
  );
}
