// What Android itself opens Pocket with, as Pocket's own links: a text shared
// from another app (_Partager_ on a bank's SMS or a receipt), and _Rappels_
// from Android's notification settings (settings.md). Neither carries an
// address, and expo-linking reads nothing else: MainActivity gives the intent
// one before expo sees it. `+native-intent.tsx` then decides, as for any link:
// it only opens a screen.
// - ACTION_SEND, text/plain: `pocket://ajouter?texte=…`;
// - NOTIFICATION_PREFERENCES: `pocket://rappels`.
// The filters are here with it: without the code they would open Home.
const {
  AndroidConfig,
  withAndroidManifest,
  withMainActivity,
} = require("expo/config-plugins");

/** More than Add's description holds; an intent can carry a megabyte. */
const TEXT_MAX = 1000;

const FILTERS = [
  {
    action: "android.intent.action.SEND",
    category: "android.intent.category.DEFAULT",
    mimeType: "text/plain",
  },
  {
    action: "android.intent.action.MAIN",
    category: "android.intent.category.NOTIFICATION_PREFERENCES",
  },
];

const name = (value) => ({ $: { "android:name": value } });

/** Adds the filters to the launcher activity (once). */
function addIntentFilters(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const filters = activity["intent-filter"] ?? [];
  const has = (key, value) => (f) =>
    (f[key] ?? []).some((e) => e.$["android:name"] === value);
  for (const { action, category, mimeType } of FILTERS) {
    if (
      filters.some(
        (f) => has("action", action)(f) && has("category", category)(f),
      )
    )
      continue;
    filters.push({
      action: [name(action)],
      category: [name(category)],
      ...(mimeType ? { data: [{ $: { "android:mimeType": mimeType } }] } : {}),
    });
  }
  activity["intent-filter"] = filters;
  return manifest;
}

const MARK = "// Android's own intents, as Pocket's links.";

const METHODS = `
  ${MARK}
  private fun asPocketLink(intent: Intent) {
    // Reopened from the recent apps: Android hands over the old intent.
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val link = when {
      intent.action == Intent.ACTION_SEND && intent.type == "text/plain" -> {
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (text.isNullOrBlank()) return
        Uri.parse("pocket://ajouter").buildUpon()
          .appendQueryParameter("texte", text.take(${TEXT_MAX}))
          .build()
      }
      intent.hasCategory("android.intent.category.NOTIFICATION_PREFERENCES") ->
        Uri.parse("pocket://rappels")
      else -> return
    }
    intent.action = Intent.ACTION_VIEW
    intent.data = link
  }

  override fun onNewIntent(intent: Intent) {
    asPocketLink(intent)
    super.onNewIntent(intent)
  }
`;

/** Reads the intent before expo does, at launch and while Pocket is open (once). */
function addIncomingIntents(src) {
  if (src.includes(MARK)) return src;
  if (/override fun onNewIntent\(/.test(src))
    throw new Error("incoming-intents: MainActivity already has onNewIntent");
  const out = AndroidConfig.CodeMod.addImports(
    src,
    ["android.content.Intent", "android.net.Uri"],
    false,
  );
  const create = /^([ \t]*)super\.onCreate\(/m;
  if (!create.test(out))
    throw new Error("incoming-intents: no super.onCreate( in MainActivity");
  const end = out.lastIndexOf("}");
  return `${out.slice(0, end)}${METHODS}${out.slice(end)}`.replace(
    create,
    (all, indent) => `${indent}asPocketLink(intent)\n${all}`,
  );
}

function withIncomingIntents(config) {
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = addIntentFilters(cfg.modResults);
    return cfg;
  });
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== "kt")
      throw new Error("incoming-intents: MainActivity must be Kotlin");
    cfg.modResults.contents = addIncomingIntents(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = Object.assign(withIncomingIntents, {
  addIncomingIntents,
  addIntentFilters,
});
