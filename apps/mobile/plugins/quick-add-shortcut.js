// The quick-add launcher shortcuts (patterns § Quick-add shortcut, 09-content
// § Quick-add shortcut, 11-platforms § Android): three static ones, so they
// exist from install, before the app has ever run. Long-press the launcher
// icon: _Dépense_ (long label _Ajouter une dépense_) first, then _Revenu_ and
// _Virement_, Add's other types; each a white symbol on Encre, opening
// `pocket://ajouter` (R25), with its type, which the router sends to `/add`.
// Expo's app config can't declare static shortcuts, so this plugin writes
// `res/xml/shortcuts.xml`, the icons, the labels, and the
// `android.app.shortcuts` meta-data on the launcher activity.
const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withDangerousMod,
  withStringsXml,
} = require("expo/config-plugins");

/** Encre (`pocket.brand`, light) and its content (`onPrimary`); a test keeps them equal to the tokens. */
const ENCRE = "#3A47E7";
const ON_ENCRE = "#FFFFFF";
const LINK = "pocket://ajouter";

/**
 * In their order. `name`: their resources' (`shortcut_<name>`). `symbol`:
 * Material Symbols Rounded (24dp grid, weight 400), the + button's own icons.
 */
const SHORTCUTS = [
  {
    id: "add_expense",
    name: "add",
    short: "Dépense",
    long: "Ajouter une dépense",
    link: LINK,
    symbol:
      "M440,520L240,520Q223,520 211.5,508.5Q200,497 200,480Q200,463 211.5,451.5Q223,440 240,440L440,440L440,240Q440,223 451.5,211.5Q463,200 480,200Q497,200 508.5,211.5Q520,223 520,240L520,440L720,440Q737,440 748.5,451.5Q760,463 760,480Q760,497 748.5,508.5Q737,520 720,520L520,520L520,720Q520,737 508.5,748.5Q497,760 480,760Q463,760 451.5,748.5Q440,737 440,720L440,520Z",
  },
  {
    id: "add_income",
    name: "income",
    short: "Revenu",
    long: "Ajouter un revenu",
    link: `${LINK}?type=income`,
    symbol:
      "M560 520Q510 520 475 485Q440 450 440 400Q440 350 475 315Q510 280 560 280Q610 280 645 315Q680 350 680 400Q680 450 645 485Q610 520 560 520ZM280 640Q247 640 223.5 616.5Q200 593 200 560V240Q200 207 223.5 183.5Q247 160 280 160H840Q873 160 896.5 183.5Q920 207 920 240V560Q920 593 896.5 616.5Q873 640 840 640ZM360 560H760Q760 527 783.5 503.5Q807 480 840 480V320Q807 320 783.5 296.5Q760 273 760 240H360Q360 273 336.5 296.5Q313 320 280 320V480Q313 480 336.5 503.5Q360 527 360 560ZM760 800H120Q87 800 63.5 776.5Q40 753 40 720V320Q40 303 51.5 291.5Q63 280 80 280Q97 280 108.5 291.5Q120 303 120 320V720H760Q777 720 788.5 731.5Q800 743 800 760Q800 777 788.5 788.5Q777 800 760 800Z",
  },
  {
    id: "add_transfer",
    name: "transfer",
    short: "Virement",
    long: "Virement",
    link: `${LINK}?type=transfer`,
    symbol:
      "M233 640 308 715Q319 726 319 742.5Q319 759 308 771Q296 783 279.5 783Q263 783 251 771L108 628Q102 622 99.5 615Q97 608 97 600Q97 592 99.5 585Q102 578 108 572L252 428Q264 416 280 416.5Q296 417 308 429Q319 441 319.5 457Q320 473 308 485L233 560H480Q497 560 508.5 571.5Q520 583 520 600Q520 617 508.5 628.5Q497 640 480 640ZM727 400H480Q463 400 451.5 388.5Q440 377 440 360Q440 343 451.5 331.5Q463 320 480 320H727L652 245Q641 234 641 217.5Q641 201 652 189Q664 177 680.5 177Q697 177 709 189L852 332Q858 338 860.5 345Q863 352 863 360Q863 368 860.5 375Q858 382 852 388L708 532Q696 544 680 543.5Q664 543 652 531Q641 519 640.5 503Q640 487 652 475Z",
  },
];

function shortcutXml(pkg, { id, name, link }) {
  return `  <shortcut
    android:shortcutId="${id}"
    android:enabled="true"
    android:icon="@drawable/shortcut_${name}"
    android:shortcutShortLabel="@string/shortcut_${name}_short"
    android:shortcutLongLabel="@string/shortcut_${name}_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${link}"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity" />
  </shortcut>
`;
}

function shortcutsXml(pkg) {
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${SHORTCUTS.map((s) => shortcutXml(pkg, s)).join("")}</shortcuts>
`;
}

/** Before Android 8: a full circle of Encre with the glyph. */
function iconXml(symbol) {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp" android:height="48dp"
  android:viewportWidth="960" android:viewportHeight="960">
  <path android:fillColor="${ENCRE}" android:pathData="M480,0a480,480 0,1 1,0 960a480,480 0,1 1,0 -960Z" />
  <group android:scaleX="0.5" android:scaleY="0.5" android:pivotX="480" android:pivotY="480">
    <path android:fillColor="${ON_ENCRE}" android:pathData="${symbol}" />
  </group>
</vector>
`;
}

/** The glyph alone, for the adaptive icon's foreground (safe zone: the middle 66dp of 108dp). */
function foregroundXml(symbol) {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="108dp" android:height="108dp"
  android:viewportWidth="960" android:viewportHeight="960">
  <group android:scaleX="0.4" android:scaleY="0.4" android:pivotX="480" android:pivotY="480">
    <path android:fillColor="${ON_ENCRE}" android:pathData="${symbol}" />
  </group>
</vector>
`;
}

/** Android 8+: the launcher masks it to its shortcut circle. */
function adaptiveIconXml(name) {
  return `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/shortcut_add_background" />
  <foreground android:drawable="@drawable/shortcut_${name}_foreground" />
</adaptive-icon>
`;
}

function colorsXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="shortcut_add_background">${ENCRE}</color>
</resources>
`;
}

/** Adds the labels to `strings.xml` (once). */
function addShortcutStrings(xml) {
  const list = xml.resources.string ?? [];
  const set = (name, value) => {
    const found = list.find((s) => s.$ && s.$.name === name);
    if (found) found._ = value;
    else list.push({ $: { name }, _: value });
  };
  for (const { name, short, long } of SHORTCUTS) {
    set(`shortcut_${name}_short`, short);
    set(`shortcut_${name}_long`, long);
  }
  xml.resources.string = list;
  return xml;
}

function isLauncher(activity) {
  return (activity["intent-filter"] ?? []).some((f) =>
    (f.category ?? []).some(
      (c) => c.$["android:name"] === "android.intent.category.LAUNCHER",
    ),
  );
}

/** Declares the shortcuts on the launcher activity (once). */
function addShortcutMetaData(manifest) {
  const app = manifest.manifest.application?.[0];
  const activity = (app?.activity ?? []).find(isLauncher);
  if (!activity) throw new Error("quick-add-shortcut: no launcher activity");
  const meta = activity["meta-data"] ?? [];
  if (!meta.some((m) => m.$["android:name"] === "android.app.shortcuts")) {
    meta.push({
      $: {
        "android:name": "android.app.shortcuts",
        "android:resource": "@xml/shortcuts",
      },
    });
  }
  activity["meta-data"] = meta;
  return manifest;
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function withQuickAddShortcut(config) {
  const pkg = config.android?.package;
  if (!pkg) throw new Error("quick-add-shortcut: android.package is required");
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const res = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res",
      );
      write(path.join(res, "xml/shortcuts.xml"), shortcutsXml(pkg));
      for (const { name, symbol } of SHORTCUTS) {
        const icon = `shortcut_${name}`;
        write(path.join(res, `drawable/${icon}.xml`), iconXml(symbol));
        write(
          path.join(res, `drawable/${icon}_foreground.xml`),
          foregroundXml(symbol),
        );
        write(
          path.join(res, `drawable-anydpi-v26/${icon}.xml`),
          adaptiveIconXml(name),
        );
      }
      write(path.join(res, "values/shortcut_colors.xml"), colorsXml());
      return cfg;
    },
  ]);
  config = withStringsXml(config, (cfg) => {
    cfg.modResults = addShortcutStrings(cfg.modResults);
    return cfg;
  });
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = addShortcutMetaData(cfg.modResults);
    return cfg;
  });
  return config;
}

module.exports = Object.assign(withQuickAddShortcut, {
  shortcutsXml,
  iconXml,
  adaptiveIconXml,
  addShortcutStrings,
  addShortcutMetaData,
  ENCRE,
  ON_ENCRE,
  SHORTCUTS,
});
