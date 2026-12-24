import { OBJECTS_COPY } from "@pocket/shared";
import { colors, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import plugin from "./quick-add-shortcut.js";

const {
  shortcutsXml,
  iconXml,
  adaptiveIconXml,
  addShortcutMetaData,
  addShortcutStrings,
  ENCRE,
  ON_ENCRE,
  SHORTCUTS,
} = plugin;

describe("quick-add shortcut plugin (patterns § Quick-add shortcut)", () => {
  it("static shortcuts opening pocket://ajouter in the app's activity, Dépense first", () => {
    const xml = shortcutsXml("fr.matthieumnz.pocket");
    expect(xml.match(/<shortcut\s/g)).toHaveLength(3);
    expect(
      [...xml.matchAll(/android:data="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual([
      "pocket://ajouter",
      "pocket://ajouter?type=income",
      "pocket://ajouter?type=transfer",
    ]);
    // A pinned one keeps its id from one version to the next.
    expect(
      [...xml.matchAll(/android:shortcutId="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual(["add_expense", "add_income", "add_transfer"]);
    expect(xml).toContain('android:action="android.intent.action.VIEW"');
    expect(xml).toContain('android:targetPackage="fr.matthieumnz.pocket"');
    expect(xml).toContain(
      'android:targetClass="fr.matthieumnz.pocket.MainActivity"',
    );
    expect(xml).toContain(
      'android:shortcutShortLabel="@string/shortcut_add_short"',
    );
    expect(xml).toContain(
      'android:shortcutLongLabel="@string/shortcut_add_long"',
    );
    expect(xml).toContain('android:icon="@drawable/shortcut_add"');
  });

  it("labels from 09-content, the + button's words for its other types", () => {
    expect(SHORTCUTS.map((s: { short: string }) => s.short)).toEqual([
      "Dépense",
      OBJECTS_COPY.addIncome,
      OBJECTS_COPY.addTransfer,
    ]);
    const strings = addShortcutStrings({ resources: { string: [] } });
    expect(strings.resources.string).toEqual([
      { $: { name: "shortcut_add_short" }, _: "Dépense" },
      { $: { name: "shortcut_add_long" }, _: "Ajouter une dépense" },
      { $: { name: "shortcut_income_short" }, _: "Revenu" },
      { $: { name: "shortcut_income_long" }, _: "Ajouter un revenu" },
      { $: { name: "shortcut_transfer_short" }, _: "Virement" },
      { $: { name: "shortcut_transfer_long" }, _: "Virement" },
    ]);
    // Once only.
    expect(addShortcutStrings(strings).resources.string).toHaveLength(6);
  });

  it("the icons: a symbol on Encre (the brand's tokens)", () => {
    expect(ENCRE).toBe(pocket.light.brand);
    expect(ON_ENCRE).toBe(colors.light.onPrimary);
    for (const { name, symbol } of SHORTCUTS) {
      expect(iconXml(symbol)).toContain(`android:fillColor="${ENCRE}"`);
      expect(iconXml(symbol)).toContain(`android:fillColor="${ON_ENCRE}"`);
      expect(iconXml(symbol)).toContain(`android:pathData="${symbol}"`);
      expect(adaptiveIconXml(name)).toContain("<adaptive-icon");
      expect(adaptiveIconXml(name)).toContain(`shortcut_${name}_foreground`);
    }
    expect(
      new Set(SHORTCUTS.map((s: { symbol: string }) => s.symbol)).size,
    ).toBe(3);
  });

  it("declares the shortcuts on the launcher activity, once", () => {
    const manifest = {
      manifest: {
        application: [
          {
            activity: [
              {
                $: { "android:name": ".MainActivity" },
                "intent-filter": [
                  {
                    action: [
                      { $: { "android:name": "android.intent.action.MAIN" } },
                    ],
                    category: [
                      {
                        $: {
                          "android:name": "android.intent.category.LAUNCHER",
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    };
    const once = addShortcutMetaData(manifest);
    const twice = addShortcutMetaData(once);
    const activity = twice.manifest.application[0].activity[0];
    expect(activity["meta-data"]).toEqual([
      {
        $: {
          "android:name": "android.app.shortcuts",
          "android:resource": "@xml/shortcuts",
        },
      },
    ]);
  });
});
