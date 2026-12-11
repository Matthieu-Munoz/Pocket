// The file an emoji's image is stored under (quick add, Fluent 3D): both apps
// bundle `<emojiFile>.webp` (Android `assets/emoji/`, web `/emoji/`). Its code
// points in lower-case hex joined by `-`, the variation selector U+FE0F
// dropped, so `🅿️` and `🅿` share one image.

export function emojiFile(emoji: string): string {
  return [...emoji]
    .map((c) => c.codePointAt(0) ?? 0)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join("-");
}
