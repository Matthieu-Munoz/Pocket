// The recovery kit on Android (recovery-phrase.md § The recovery kit): the
// web's `/phrase/kit` page as one HTML document for Android's print dialog
// (the local PocketPrint module, on A4 whatever the phone's default
// paper), which prints it or saves it as a PDF. A plain A4 page in
// ink on white whatever the theme: the wordmark, _Kit de récupération
// Pocket_, the Google account masked after its first letter, _Créé le …_,
// _Tes 12 mots_ in large wide-set boxes, the how-to and, with the shield
// symbol, the care line. Self-contained (no font, image or network): the print view
// reads nothing else.
import {
  KEYS_COPY as C,
  dayMonthYear,
  type IsoDate,
  kitCreated,
  maskEmail,
  POCKET_GLYPH,
  shownWord,
  WORDMARK,
} from "@pocket/shared";
import { pocket } from "@pocket/tokens";
import type { PrintedPage } from "../../modules/pocket-print";

/** The Material Symbols shield (outlined, 400), in its own 960 box. */
const SHIELD = {
  viewBox: "0 -960 960 960",
  d: "M480-80q-139-35-229.5-159.5T160-516v-244l320-120 320 120v244q0 152-90.5 276.5T480-80Zm0-84q104-33 172-132t68-220v-189l-240-90-240 90v189q0 121 68 220t172 132Zm0-316Z",
};

/** Text escaped for the page. */
const text = (raw: string) =>
  raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const svg = (
  path: { viewBox: string; d: string },
  height: number,
  label?: string,
) =>
  `<svg viewBox="${path.viewBox}" height="${height}" ${
    label ? `role="img" aria-label="${text(label)}"` : 'aria-hidden="true"'
  }><path fill="currentColor" d="${path.d}"/></svg>`;

export function kitHtml(kit: {
  /** The account's address, or null when it couldn't be read (offline). */
  email: string | null;
  created: IsoDate;
  words: readonly string[];
}): string {
  const ink = pocket.light.ink;
  const paper = pocket.light.object;
  const words = kit.words
    .map(
      (word, i) =>
        `<li><span class="n">${i + 1}.</span> ${text(shownWord(word))}</li>`,
    )
    .join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>${text(C.kitTitle)}</title>
<style>
  @page { size: A4; margin: 18mm; }
  html, body { margin: 0; background: ${paper}; color: ${ink}; }
  body { font-family: sans-serif; font-size: 16px; line-height: 1.5; }
  .brand { display: flex; align-items: center; gap: 8px; }
  h1 { font-size: 24px; font-weight: 400; margin: 16px 0 8px; }
  h2 { font-size: 16px; font-weight: 500; margin: 24px 0 8px; }
  dl { display: grid; grid-template-columns: auto 1fr; column-gap: 16px; margin: 0; }
  dd { margin: 0; }
  ol { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  li { border: 2px solid ${ink}; border-radius: 8px; padding: 12px; font-size: 22px; letter-spacing: 0.1em; }
  .n { font-size: 14px; letter-spacing: 0; }
  .care { display: flex; align-items: flex-start; gap: 8px; margin-top: 16px; }
  .care svg { flex: none; }
</style>
</head>
<body>
<p class="brand">${svg(POCKET_GLYPH, 24)}${svg(WORDMARK, 24, "Pocket")}</p>
<h1>${text(C.kitTitle)}</h1>
<dl><dt>${text(C.kitAccount)}</dt><dd>${kit.email ? text(maskEmail(kit.email)) : ""}</dd></dl>
<p>${text(kitCreated(dayMonthYear(kit.created)))}</p>
<h2>${text(C.kitWords)}</h2>
<ol>${words}</ol>
<p>${text(C.kitHowTo)}</p>
<p class="care">${svg(SHIELD, 24)}<span>${text(C.kitCare)}</span></p>
</body>
</html>`;
}

/**
 * _Imprimer le kit de récupération_: the kit in Android's print dialog
 * (print or save as PDF), then the words in use count as noted (the banner
 * leaves, _Réglages_ reads _Notés_), as the web's `afterprint` does:
 * Android tells nothing more once its dialog is open. New words that will
 * replace them aren't noted by it: only _C’est noté_ puts them in place.
 */
export async function printKit(deps: {
  words(): Promise<readonly string[] | null>;
  /** The account's address; null when it can't be read (offline). */
  email(): Promise<string | null>;
  today(): IsoDate;
  /** The dialog on the page's paper (`printPage`). */
  print(page: PrintedPage): Promise<void>;
  /** Null: new words that replace others (`markNoted` isn't the print's to call). */
  markNoted: (() => Promise<void>) | null;
}): Promise<void> {
  const words = await deps.words();
  if (!words) throw new Error("keys: no words on this phone");
  const email = await deps.email().catch(() => null);
  await deps.print({
    html: kitHtml({ email, created: deps.today(), words }),
    jobName: C.kitTitle,
    paper: "A4",
  });
  await deps.markNoted?.();
}
