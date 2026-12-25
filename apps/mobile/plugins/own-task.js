// Pocket's activities have no named task (`taskAffinity=""`).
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
