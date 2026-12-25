import { expect, it } from "vitest";
import plugin from "./own-task.js";

it("Pocket's activities have no named task", () => {
  const manifest = {
    manifest: {
      application: [
        { $: { "android:name": ".MainApplication" }, activity: [] },
      ],
    },
  };
  const out = plugin.setOwnTask(manifest);
  expect(out.manifest.application[0]?.$).toEqual({
    "android:name": ".MainApplication",
    "android:taskAffinity": "",
  });
});
