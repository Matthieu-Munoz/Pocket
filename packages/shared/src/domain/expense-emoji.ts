// The emojis an expense saved with no line can carry (owner round, Settled
// point 2): a fixed grid, picked with one tap on both apps. Stored exactly as
// written here, variation selectors (U+FE0F) included. It can grow without a
// migration; removing one would leave stored rows the upsert refuses to edit.

/** In grid order, 8 per row on the web, 6 per row on Android. */
export const EXPENSE_EMOJIS: readonly string[] = [
  "🥖",
  "🥐",
  "☕",
  "🍕",
  "🍔",
  "🥗",
  "🍺",
  "🍷",
  "🛒",
  "🛍️",
  "👕",
  "👟",
  "🎁",
  "💐",
  "📦",
  "🧴",
  "💊",
  "🩺",
  "🦷",
  "👓",
  "💇",
  "🧼",
  "🏋️",
  "⚽",
  "⛽",
  "🚗",
  "🅿️",
  "🚆",
  "🚌",
  "🚲",
  "✈️",
  "🚕",
  "🏠",
  "🔧",
  "🪴",
  "🛋️",
  "💡",
  "🧹",
  "📱",
  "💻",
  "🎬",
  "🎮",
  "📚",
  "🎵",
  "🎟️",
  "🐶",
  "🐱",
  "👶",
];

const ALLOWED = new Set(EXPENSE_EMOJIS);

export function isExpenseEmoji(value: string): boolean {
  return ALLOWED.has(value);
}
