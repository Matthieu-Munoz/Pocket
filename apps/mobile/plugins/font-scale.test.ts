import { describe, expect, it } from "vitest";
import plugin from "./font-scale.js";

const { addFontScale } = plugin;

/** SDK 58's main activity as prebuild writes it (the parts the plugin reads). */
function manifest(configChanges?: string) {
  return {
    manifest: {
      application: [
        {
          activity: [
            {
              $: {
                "android:name": ".MainActivity",
                ...(configChanges === undefined
                  ? {}
                  : { "android:configChanges": configChanges }),
              },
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
}

const SDK58 =
  "keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths";

function configChanges(m: ReturnType<typeof manifest>): string[] {
  const value =
    m.manifest.application[0]?.activity[0]?.$["android:configChanges"] ?? "";
  return value.split("|");
}

describe("font-scale config plugin (Phase 4, Task MA4)", () => {
  it("the main activity handles a font size change itself: no relaunch", () => {
    const out = configChanges(addFontScale(manifest(SDK58)));
    expect(out).toContain("fontScale");
    // What Expo already handles stays.
    for (const kept of SDK58.split("|")) expect(out).toContain(kept);
    // Density is added only if the emulator shows it's needed (it isn't).
    expect(out).not.toContain("density");
  });

  it("adds it once", () => {
    const once = addFontScale(manifest(SDK58));
    const twice = addFontScale(structuredClone(once));
    expect(configChanges(twice).filter((c) => c === "fontScale")).toHaveLength(
      1,
    );
  });

  it("works when the activity declares no configChanges", () => {
    expect(configChanges(addFontScale(manifest()))).toEqual(["fontScale"]);
  });

  it("fails loudly without a launcher activity", () => {
    const m = manifest(SDK58);
    const activity = m.manifest.application[0]?.activity[0];
    if (activity) activity["intent-filter"] = [];
    expect(() => addFontScale(m)).toThrow(/launcher activity/);
  });
});
