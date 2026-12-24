import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import plugin from "./incoming-intents.js";

const { addIncomingIntents, addIntentFilters } = plugin;

/** The shape of SDK 58's generated MainActivity.kt. */
const MAIN_ACTIVITY = `package fr.matthieumnz.pocket

import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

const manifest = () => ({
  manifest: {
    application: [
      {
        $: { "android:name": ".MainApplication" },
        activity: [
          {
            $: { "android:name": ".MainActivity" },
            "intent-filter": [
              {
                action: [
                  { $: { "android:name": "android.intent.action.MAIN" } },
                ],
                category: [
                  { $: { "android:name": "android.intent.category.LAUNCHER" } },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
});

describe("Android's own intents (SY-76, SY-78)", () => {
  it("Pocket takes a shared text, and Android's notification settings open it", () => {
    const once = addIntentFilters(manifest());
    const filters = once.manifest.application[0].activity[0]["intent-filter"];
    // The launcher's own stays first.
    expect(filters).toHaveLength(3);
    expect(filters[1]).toEqual({
      action: [{ $: { "android:name": "android.intent.action.SEND" } }],
      category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
      data: [{ $: { "android:mimeType": "text/plain" } }],
    });
    expect(filters[2]).toEqual({
      action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
      category: [
        {
          $: {
            "android:name": "android.intent.category.NOTIFICATION_PREFERENCES",
          },
        },
      ],
    });
    expect(
      addIntentFilters(once).manifest.application[0].activity[0][
        "intent-filter"
      ],
    ).toHaveLength(3);
  });

  it("the intent gets its link before expo reads it, at launch and while open", () => {
    const out = addIncomingIntents(MAIN_ACTIVITY);
    expect(out).toContain("import android.content.Intent\n");
    expect(out).toContain("import android.net.Uri\n");
    expect(out.indexOf("    asPocketLink(intent)\n")).toBeLessThan(
      out.indexOf("super.onCreate(null)"),
    );
    expect(out).toMatch(
      /override fun onNewIntent\(intent: Intent\) \{\n {4}asPocketLink\(intent\)\n {4}super\.onNewIntent\(intent\)/,
    );
    expect(out).toContain('"pocket://ajouter"');
    expect(out).toContain('"pocket://rappels"');
    // Inside the class: braces balance and it still ends the file.
    expect(out.split("{").length).toBe(out.split("}").length);
    expect(out.trimEnd().endsWith("}")).toBe(true);
  });

  it("changes nothing the second time, and stops on a MainActivity it doesn't know", () => {
    const once = addIncomingIntents(MAIN_ACTIVITY);
    expect(addIncomingIntents(once)).toBe(once);
    expect(() => addIncomingIntents("class MainActivity {}")).toThrow(
      /super\.onCreate/,
    );
    expect(() =>
      addIncomingIntents("override fun onNewIntent(intent: Intent) {}"),
    ).toThrow(/onNewIntent/);
  });

  it("is in the app's plugins", () => {
    const app = JSON.parse(
      readFileSync(new URL("../app.json", import.meta.url), "utf8"),
    );
    expect(app.expo.plugins).toContain("./plugins/incoming-intents");
  });
});
