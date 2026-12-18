// The kit's parts live in the kit (audit RC27, AS-20): native dialogs and
// menus are built once, in `ui/system` (`ConfirmDialog`, `OverflowMenu`,
// `SelectMenu`), never per screen; and the parts every screen uses don't sit
// in a screen's folder. Strict.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });
}

const NATIVE = /\b(AlertDialog|DropdownMenuPopup)\b/;

describe("the kit's homes", () => {
  it("builds native dialogs and menus in ui/system only", () => {
    const outside = sources(SRC)
      .map((path) => relative(SRC, path))
      .filter((file) => !/^(ui\/system|test)\//.test(file))
      .filter((file) =>
        NATIVE.test(
          readFileSync(join(SRC, file), "utf8")
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\/\/.*$/gm, ""),
        ),
      );
    expect(outside).toEqual([]);
  });

  it("keeps the app-wide parts out of Plan's folder", () => {
    const moved = [
      "FormSheet",
      "FormError",
      "OverflowMenu",
      "PlanDialogs",
      "GroupAvatar",
      "press-once",
    ];
    expect(
      moved.filter(
        (name) =>
          existsSync(join(SRC, "ui/plan", `${name}.tsx`)) ||
          existsSync(join(SRC, "ui/plan", `${name}.ts`)),
      ),
    ).toEqual([]);
  });

  it("pulls to refresh through system/Refreshable only (AS-13)", () => {
    const outside = sources(SRC)
      .map((path) => relative(SRC, path))
      .filter((file) => file !== "ui/system/Refreshable.tsx")
      .filter((file) =>
        /\bPullToRefreshBox\b/.test(readFileSync(join(SRC, file), "utf8")),
      );
    expect(outside).toEqual([]);
  });

  it("gates every screen root that reads the store (RA-02)", () => {
    const roots = [
      "ui/home/HomeScreen.tsx",
      "ui/activity/ActivityScreen.tsx",
      "ui/activity/SearchView.tsx",
      "ui/activity/LineActivityScreen.tsx",
      "ui/activity/HistoryScreen.tsx",
      "ui/plan/PlanScreen.tsx",
      "ui/ahead/AheadScreen.tsx",
      "ui/subscriptions/SubscriptionsScreen.tsx",
      "ui/accounts/ComptesList.tsx",
      "ui/accounts/ComptesDetail.tsx",
      "ui/close/CloseScreen.tsx",
      "ui/setup/SetupScreen.tsx",
    ];
    expect(
      roots.filter(
        (file) =>
          !/\b(StoreGate|StoreFailed)\b/.test(
            readFileSync(join(SRC, file), "utf8"),
          ),
      ),
    ).toEqual([]);
  });
});
