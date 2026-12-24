// Pocket's activities belong to no named task (`taskAffinity=""`): another
// app can't have its own activity shown in Pocket's place in the recents, or
// come back with it. The launcher and the links open Pocket as before
// (MainActivity is `singleTask`).
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

function setOwnTask(manifest) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  app.$["android:taskAffinity"] = "";
  return manifest;
}

module.exports = Object.assign(
  (config) =>
    withAndroidManifest(config, (cfg) => {
      cfg.modResults = setOwnTask(cfg.modResults);
      return cfg;
    }),
  { setOwnTask },
);
