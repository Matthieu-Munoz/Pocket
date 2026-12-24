import { expect, it } from "vitest";
import plugin from "./own-task.js";

it("no activity of Pocket's names a task another app could join", () => {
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
