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
  SHORT_LABEL,
  LONG_LABEL,
} = plugin;

describe("quick-add shortcut plugin (patterns § Quick-add shortcut)", () => {
  it("one static shortcut opening pocket://ajouter in the app's activity", () => {
    const xml = shortcutsXml("fr.matthieumnz.pocket");
    expect(xml.match(/<shortcut\s/g)).toHaveLength(1);
    expect(xml).toContain('android:data="pocket://ajouter"');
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

  it("labels from 09-content: Dépense, Ajouter une dépense", () => {
    expect(SHORT_LABEL).toBe("Dépense");
    expect(LONG_LABEL).toBe("Ajouter une dépense");
    const strings = addShortcutStrings({ resources: { string: [] } });
    expect(strings.resources.string).toEqual([
      { $: { name: "shortcut_add_short" }, _: "Dépense" },
      { $: { name: "shortcut_add_long" }, _: "Ajouter une dépense" },
    ]);
    // Once only.
    expect(addShortcutStrings(strings).resources.string).toHaveLength(2);
  });

  it("the icon: add on Encre (the brand's tokens)", () => {
    expect(ENCRE).toBe(pocket.light.brand);
    expect(ON_ENCRE).toBe(colors.light.onPrimary);
    expect(iconXml()).toContain(`android:fillColor="${ENCRE}"`);
    expect(iconXml()).toContain(`android:fillColor="${ON_ENCRE}"`);
    expect(adaptiveIconXml()).toContain("<adaptive-icon");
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
