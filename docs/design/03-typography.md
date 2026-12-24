# 3. Typography

One typeface, **Google Sans Flex**, for everything on Android and web. Personality comes from how its axes are used: crisp for words, round for titles, soft and round for numbers, slanted for anything planned.

## The typeface

**Google Sans Flex** (SIL Open Font License, Google Fonts, added November 2025). It is the typeface Material 3 Expressive is designed around, so native components look right in it.

Variable axes Pocket uses:

| Axis                | Range     | Pocket use                                                                                                          |
| ------------------- | --------- | ------------------------------------------------------------------------------------------------------------------- |
| `wght` weight       | 1 to 1000 | 400 body, 500 labels and `titleLarge`, 550 display and headline roles, 600 `titleMedium`, `titleSmall` and the hero |
| `wdth` width        | 25 to 151 | 100 everywhere, 110 for the hero amount (a touch wide and sturdy)                                                   |
| `opsz` optical size | 1 to 144  | Matches the point size (auto on web; fixed per static instance on Android)                                          |
| `ROND` roundness    | 0 to 100  | 0 for words (title, body and label roles), 60 for amounts, 100 for display and headline roles and the hero amount   |
| `slnt` slant        | −10 to 0  | −10 for planned amounts (pencil), 0 otherwise                                                                       |

OpenType features: `tnum` (tabular figures) on every amount except Home's figure (`pnum`), `lnum` lining figures, `zero` off. `ss01` and `ss02` stay off unless a later review picks them.

Fallback stack: `"Google Sans Flex", "Roboto Flex", Roboto, system-ui, sans-serif`. Both fallbacks have tabular figures; slant and roundness are lost, so pencil numbers must still be distinguishable by color and context (they are: see [Pencil and ink](#pencil-and-ink)).

## Type scale

Pocket uses the Material 3 type-scale **roles** with Pocket's values. Sizes are `sp` on Android and `rem` on web (1rem = 16px; values below in px).

| Role             | Size / line height | Weight | Tracking | Pocket uses it for                                                                                                                                                                              |
| ---------------- | ------------------ | ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `displayLarge`   | 57 / 64            | 550    | −0.5     | Web hero amount fallback only (the hero has its own style)                                                                                                                                      |
| `displayMedium`  | 45 / 52            | 550    | −0.25    | Not used in v1 (the month close leftover is money: `amount.display`)                                                                                                                            |
| `displaySmall`   | 36 / 44            | 550    | 0        | Not used in v1 (big figures are money: pot balance and leftover use `amount.display`)                                                                                                           |
| `headlineLarge`  | 32 / 40            | 550    | 0        | Web page titles (_Plan_, _Activité_), the web month heading at medium and up                                                                                                                    |
| `headlineMedium` | 28 / 36            | 550    | 0        | Setup step titles                                                                                                                                                                               |
| `headlineSmall`  | 24 / 32            | 550    | 0        | Top-level header titles and Accueil's month heading (Android, web compact), dialog titles, sheet titles, empty-state headline                                                                   |
| `titleLarge`     | 22 / 28            | 500    | 0        | Android small top app bar title, Accueil's month heading once compressed, the web month row's name (medium+), card-level figures                                                                |
| `titleMedium`    | 16 / 24            | 600    | 0        | The month strip's name, list row primary text when emphasised; a section title on a screen with no locked prototype. On the redesigned screens a section title is `object.sectionTitle` (below) |
| `titleSmall`     | 14 / 20            | 600    | 0.1      | Group headers inside lists, day headers in Activity                                                                                                                                             |
| `bodyLarge`      | 16 / 24            | 400    | 0        | List row primary text, form values, paragraphs                                                                                                                                                  |
| `bodyMedium`     | 14 / 20            | 400    | 0.1      | Secondary row text, descriptions, helper text                                                                                                                                                   |
| `bodySmall`      | 12 / 16            | 400    | 0.2      | Meta (account, date, tag), the header's range line, chart axis labels                                                                                                                           |
| `labelLarge`     | 14 / 20            | 500    | 0.1      | Buttons, tabs, chips, segmented buttons, the back-to-now accessory (Android: font scale capped at 1.15)                                                                                         |
| `labelMedium`    | 12 / 16            | 500    | 0.3      | The dock's selected-tab label (emphasized, 600, font scale capped at 1.15), rail labels, badges, small chips                                                                                    |
| `labelSmall`     | 11 / 16            | 500    | 0.4      | Chart annotations, the "modifié après clôture" note. Never smaller.                                                                                                                             |

Notes:

- **Display and headline roles are round** (D34): `ROND 100` and weight 550 (50 over their previous 500), so titles carry the brand's roundness like the hero. Title, body and label roles keep `ROND 0`: words stay crisp. In `tokens.json` these roles carry `fontWeight: 550` and `fontVariationSettings: "ROND" 100`; the web applies the latter from `--text-<role>--font-variation-settings` in `globals.css` (Tailwind doesn't apply it by itself), Android uses the `PocketDisplay-Round` instance ([Font files](#font-files)).
- Weights are one step heavier than Material's Roboto baseline for headlines and titles, because Google Sans Flex is lighter in color at the same weight. Body stays at 400.
- Tracking is tighter than the Roboto baseline (Google Sans Flex is already open). Values are in hundredths of an em ×100 as Compose expects (`0.1` = 0.1sp at 14sp ≈ 0.007em). On web use `letter-spacing` in `em`: `0.1` → `0.007em`.
- Use the **emphasized** variant (+100 weight) only for a single word or figure that must stand out inside a run of the same role, such as the amount in _Il reste **42 €** pour 3 jours_. Never for whole paragraphs.
- A role's weight doesn't change otherwise: no `bodyLarge` at 500 for a row name. If a text needs more weight, pick the role that has it (`titleMedium`). The only other weight change is pencil's −50 on amounts ([Pencil and ink](#pencil-and-ink)).

### Object type scale

The redesigned screens (Home, Comptes, Plan, Activité, À venir, Abonnements; [locked prototypes](prototypes/README.md)) set their objects' text at sizes Material's roles don't have. They are roles of their own, `typography.object.*` in `tokens.json` (findings ledger RC4), measured against the locks: web `text-object-<role>` (`text-object-label`, `text-object-section-title`…), Android `objectType.<role>` from `@pocket/tokens`. No tracking; `ROND 0` like the title and body roles, except `object.sectionTitle`, which keeps the lock's `ROND 60` (`.sec h4`). A literal size on an object is a bug: the web's `tokens-usage` and Android's `kit-literals` tests reject them.

| Role                  | Size / line | Weight | The locks' rule                    | Used for                                                                     |
| --------------------- | ----------- | ------ | ---------------------------------- | ---------------------------------------------------------------------------- |
| `object.name`         | 16 / 22     | 500    | `.lab`, `.hb .who`                 | An object's name: a bar's or a row's line, a sheet row's label               |
| `object.label`        | 15 / 20     | 550    | chips, segments, `.pick` values    | A label on an object: a chip, a segment, a ticket's chip, a pick row's value |
| `object.labelLoose`   | 15 / 22     | 400    | `.res`, `.saym`, `.left`           | A pencil sentence beside an object                                           |
| `object.detail`       | 14 / 19     | 400    | `.slip .sub`, `.pace small`        | A slip's second line, a pace's note                                          |
| `object.caption`      | 13 / 16     | 400    | `.ya small`, `.hist span`          | A caption under an amount or a column                                        |
| `object.captionLoose` | 13 / 17     | 400    | `.pot em`, `.tkb em`, `.sg > span` | A caption that may run to two lines; the split's captions                    |
| `object.sectionTitle` | 18 / 24     | 600    | `.shd h4`                          | A section's title (_Ce qui change_, _Mois après mois_, Home's sections)      |
| `object.paneSubhead`  | 16 / 22     | 600    | `h5.hh`                            | A heading inside a pane (_Au fil du mois_, _À date fixe_ in Activité)        |
| `object.sheetHero`    | 19 / 25     | 600    | `.verd`, `.pot b`                  | A sheet's verdict line (_Combien ça coûte ?_)                                |

Two amount styles join them: `amount.entrySheet` (54 / 64, 600, `wdth 110`, `ROND 100`, tabular; the `€` at the digits' size), the amount typed in an object sheet (the locks' `.amtin`; Add keeps `amount.entry`), and `amount.pocketFigure` (52 / 58, 600, `wdth 108`, `ROND 100`, −0.02 em, proportional) with `amount.pocketFigureCents` (28, 550), the figure in Plan's, À venir's and Activité's pockets (`plan.css .mar`; Home's figure keeps `amount.figure`). The pencil figure keeps its weight, as every object amount does.

Three more amount steps have no Material size either (WS-04b): `amount.step` (20 / 24, 600), a stepper's value and a pot's goal in a narrow pane; `amount.potGoal` (34 / 40, 600, `ROND 80`), a pot's goal beside its ring in Comptes' detail; and `amount.entryPane` (46 / 60, 600, `wdth 108`, `ROND 100`), the amount typed in Plan's line editor at large width.

### Lock text values

A few of Android's objects override one value of a role with the lock's own number (D14.8, AS-10b). The number is a token in `lock.fontSize` / `lock.lineHeight` ([04-layout § Lock values](04-layout.md#lock-values)), not a new role: the role around it stays.

| Token                                                      | Size / line | Where                                                                     |
| ---------------------------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| `lock.fontSize.figureUnder`, `lock.lineHeight.figureUnder` | 15 / 21     | FigureButton's line under the figure                                      |
| `lock.fontSize.ticketName`, `lock.lineHeight.ticketName`   | 15 / 19     | Ticket's name (the lock's `.tkb > span`)                                  |
| `lock.fontSize.note`, `lock.lineHeight.note`               | 13 / 18     | PocketAccountRows' note                                                   |
| `lock.fontSize.sheetTotal`, `lock.lineHeight.sheetTotal`   | 24 / 26     | SheetRows' total                                                          |
| `lock.lineHeight.tight`                                    | line 18     | FilledPocket's name, PocketAccountRows' planned amount, Ticket's stub day |
| `lock.lineHeight.slipTitle`                                | line 21     | SlipStack's front title                                                   |

### Amount styles

Money has its own styles. All of them: `tnum`, `lnum`, `ROND 60` (soft numerals) unless noted.

| Style              | Size / line                                                                                                   | Weight | Axes                                                                                | Where                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `amount.hero`      | Home 80 / 58 (64 from 1 000 €, 70 under 350 wide); the close's and setup's hero: Android 64 / 68, web 88 / 92 | 600    | `wdth 110`, `ROND 100`, `opsz 144`; on Home no tracking and `pnum`, elsewhere −1.5% | _Reste à dépenser_, ink on the yellow stroke in the pocket. One per screen.      |
| `amount.heroCents` | Home 36 (30 from 1 000 €); elsewhere 50% of the hero                                                          | 550    | `wdth 110`, `ROND 100`, `opsz 72`                                                   | The `,85 €` part, baseline-aligned on the hero's line                            |
| `amount.display`   | 36 / 44                                                                                                       | 600    | `ROND 60`                                                                           | Month close leftover, pot balance, loan remaining on detail screens              |
| `amount.title`     | 22 / 28                                                                                                       | 600    | `ROND 60`                                                                           | Per day / this week beside the hero, account balances, totals in section headers |
| `amount.body`      | 16 / 24                                                                                                       | 500    | `ROND 60`                                                                           | Amounts in list rows (transactions, lines)                                       |
| `amount.small`     | 14 / 20                                                                                                       | 500    | `ROND 60`                                                                           | Second amount in a row (_sur 155 €_), year grid cells on web                     |
| `amount.caption`   | 12 / 16                                                                                                       | 500    | `ROND 60`                                                                           | Chart labels, inline notes                                                       |
| `amount.key`       | 28 / 32                                                                                                       | 500    | `ROND 100`                                                                          | Keypad digits                                                                    |
| `amount.entry`     | 56 / 60                                                                                                       | 600    | `wdth 110`, `ROND 100`                                                              | The amount being typed on Add                                                    |

**On [objects](components/pocket-objects.md)** the same axes (`ROND 60`, tabular) at the object's own size: 30 / 36 on the account path, 26 / 30 in an opened bar, 24 / 30 on a level card, 23 / 28 in the pace row, 18 / 23 or 18 / 24 in an account row or on a ticket, 17 / 23 under a pot, weight 600. A ticket's date is 34 / 40, `wdth 108`, `ROND 100`.

Home's hero in a future month is round, wide **and** slanted. The web sets the axes; Android needs the instance `PocketHero-Pencil` ([Font files](#font-files)).

**Amounts in fields** use the amount styles, not `bodyLarge`: the main amount of a form (_Montant_ in the line editor, the move money sheet, _Solde affiché par ta banque_) is `amount.display`'s axes at `headlineSmall` size (24 / 32, wght 600, `ROND 60`, tabular); every other amount field is at `titleLarge` size (22 / 28). Values typed into a field are upright and ink even when they are planned amounts (slanted text under a caret is hard to edit); the `€` suffix is in pencil color, upright. See [Text field family](components/pocket-controls.md#text-field-family).

**Field labels** sit above the field in `labelLarge` at weight 500, `onSurface` (`primary` while focused), never floating inside it. An optional field adds _(facultatif)_ after the label in `onSurfaceVariant`.

The hero shrinks to fit its width, down to 22 (Android: `amount.title`, so the cents and the `€` stay on its line at 200 %) or 56 (web), before the cents part drops below the baseline on a second line. It never truncates.

`amount.entry` shrinks the same way, 2 at a time, down to 40 / 44 (same weight and axes) when `99 999,99 €` doesn't fit the width. It never wraps.

## Pencil and ink

The core of [the direction](01-direction.md#the-idea-le-cahier), applied to type.

|                            | Ink (real)                                                      | Pencil (planned)                                                              |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Color                      | `pocket.ink` (`onSurface`); on a brand surface `pocket.onBrand` | `pocket.pencil` (`onSurfaceVariant`); on a brand surface `pocket.brandPencil` |
| Slant                      | `slnt 0` (upright)                                              | `slnt −10` (oblique)                                                          |
| Weight                     | style weight                                                    | style weight −50; on [objects](components/pocket-objects.md) the weight stays |
| Prefix in compact contexts | none                                                            | none: the style carries it. Use the word _prévu_ in labels when space allows. |

Examples (style → rendering):

- Line row: _Courses_, then **64,30 €** (ink) _sur 155 €_ (pencil).
- Coming month: _Marge prévue_ _582,35 €_ (pencil, whole figure, since everything in the future is planned).
- Year grid: past months show ink, future months pencil, the current month shows ink with the planned figure in pencil beneath it.
- Due bill (automatic off): _Électricité_ _68 €_ (pencil) until confirmed, then **71,20 €** (ink).

The rule holds on every surface: the tinted page, a white field or object, the _Encre_ card and the dark ink page. On the brand surface the two colors are closer (`pocket.onBrand` and `pocket.brandPencil`, and the same color in high contrast), so the slant and the −50 weight carry more of the difference there; the word _prévu_ still appears wherever both kinds share a view.

The slant is a reinforcement, not the only signal: pencil figures also differ in color, and a label or column says _prévu_ / _réel_ wherever both kinds appear in one view. Screen readers announce planned amounts with the word _prévu_ (see [10-accessibility.md](10-accessibility.md)).

Never slant words. Never slant a real amount for emphasis.

## Money

Format with Pocket's own formatters in `@pocket/shared` (`format/`: `formatMoney`, `spokenMoney`, and the date formatters), never with `Intl`. They build the string from the digits and from tables, because ICU's output differs between Node, browsers and Hermes (which space character, where the sign goes), and the same cents must give the same characters on the server, the web and the phone. The rules below are what they produce.

| Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Example                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| Thousands separator is a narrow no-break space (U+202F); the space before € is a no-break space (U+00A0). Never let an amount wrap. Where the app font draws U+202F under 0,15 em wide (after a _1_ it can all but vanish: _1 800,00_ reading _1800,00_), the money text widens it on screen so that at least 0,3 em of blank shows between the digits, after a _1_ too (audit R3; the web measures it in `e2e/separator.spec.ts`; Android adds 0,12 em of letter spacing, `separator.ts`); the string keeps U+202F, so exports and spoken text don't change (visual hierarchy audit X3, audit round). | `1 234,56 €`                     |
| Decimal comma.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `12,40 €`                        |
| Minus is the real minus sign (U+2212), not a hyphen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `−48 €`                          |
| Plus sign only on money coming in, in lists that mix in and out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `+1 850,00 €`                    |
| **Real** amounts always show cents.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `35,00 €`                        |
| **Planned** amounts hide cents when they are zero.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `35 €`, `116,67 €`               |
| Hero: euros large, cents half size, baseline-aligned, on the swipe in `pocket.onHeroSwipe` like the euros. When cents are zero they still show (`,00`) so the number doesn't jump in width as you spend.                                                                                                                                                                                                                                                                                                                                                                                               | `1 234,56 €`                     |
| Year grid and charts round to the euro; the exact value is in the tooltip or detail.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `1 235` (column header says _€_) |
| Percent with a narrow no-break space.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `80 %`                           |
| Large compact numbers are never abbreviated (no _1,2 k€_). Pocket's numbers fit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                  |

Sign conventions per context:

- Expense lists: expenses unsigned (it's a spending list), refunds and income with `+`.
- Account history: signed both ways (`−12,40 €`, `+300,00 €`), because direction matters for a balance.
- Margins and leftovers: signed only when negative (`−48 €`); positive is unsigned.
- Overspend is described in words (_20 € de plus que prévu_), not as a negative number.

## Dates and time

French formats, Monday-first weeks (spec).

| Context                      | Format                                                                                                      | Example                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Day header in lists          | weekday + day + month                                                                                       | _Lundi 7 décembre_ (_Aujourd’hui_, _Hier_ for the last two days) |
| Compact date in a row        | day + short month; day 1 is _1er_                                                                           | _7 déc._, _1er déc._                                             |
| Full numeric (forms, export) | dd/mm/yyyy; the Pocket date field shows this on both platforms, the long form only in the picker's headline | _07/12/2026_                                                     |
| Budget month name            | month + year when not the current year                                                                      | _Juillet_, _Juillet 2027_                                        |
| Budget month range           | day + short month, both ends                                                                                | _5 juil. → 4 août_ (arrow is the range glyph, not decoration)    |
| Week                         | _Semaine du 7 déc._                                                                                         |                                                                  |
| Time                         | 24-hour with colon                                                                                          | _20:30_                                                          |
| Relative due date            | plain words                                                                                                 | _Demain_, _Le 15_                                                |

Month and weekday names are lowercase in running text (_en juillet_) and capitalised at the start of a title or label (_Juillet 2026_).

## French typography details

- No-break space before `:`, narrow no-break space before `;`, `!`, `?` and inside guillemets `« … »`. Pocket's copy rarely needs `!`.
- Typographic apostrophe `’` (U+2019), never `'`.
- Ellipsis `…` (one character).
- Sentence case everywhere: _Ajouter une dépense_, not _Ajouter Une Dépense_. No all caps anywhere, including buttons (Material 3 no longer uses all-caps buttons).
- Numbers below ten are written as digits in the UI (_3 jours_), not words.

## Layout of text

- Body line length: 45 to 70 characters on web (`max-width: 68ch` on paragraphs and forms). Lists and tables can be wider.
- Left aligned. Amounts are right aligned in lists and tables so tabular figures line up by the decimal comma. Centered text only for the hero block, empty states and the keypad display.
- Paragraph spacing: one line height of the role.
- Truncation: line, pot, group, account and tag names wrap by words on the screens and are never cut with an ellipsis (D16.26). Only a choice list's titles, app-bar titles, select values and a chart's reading label keep to one line. Amounts never truncate; the label next to them gives way.
- Hyphenation off (French UI words are short; hyphenated amounts are unreadable).

## Scaling

- Respect the system font size on Android (up to 200%, nonlinear scaling from Android 14) and browser zoom on web.
- At 130% and above, rows that put a label and an amount side by side stack the amount under the label instead of truncating.
- The hero and `amount.entry` scale nonlinearly (they're already large) and shrink-to-fit applies after scaling.
- Never set a fixed height on a text container.
- Android scales a line height as a size of its own, so a large role loses room as it grows (at 200%, 22 over 28 becomes 35 over 37), and React Native cuts a `Text` at its lines: the foot of a _g_ is lost. The titles of the slips (Clôture, Point de la semaine) are drawn with `overflow: "visible"`: whole letters, nothing moves.

## Font files

**Web:** load the variable font from Google Fonts with the axes Pocket uses, latin subset, `font-display: swap`:

```
family=Google+Sans+Flex:opsz,slnt,wdth,wght,ROND@6..144,-10..0,100..110,400..600,0..100
```

Set axes with `font-variation-settings` per style, and `font-feature-settings: "tnum", "lnum"` on amounts.

**Android:** React Native and Compose handle font weights reliably, other axes less so. Ship **static instances** generated from the variable font (fonttools `varLib.instancer`), subset to Latin, French punctuation, `€`, U+202F, U+00A0 and U+2212. Load them with `expo-font` and reference them by name from both React Native text and Expo UI `Text`.

| File                       | Axes                                            | Styles that use it                    |
| -------------------------- | ----------------------------------------------- | ------------------------------------- |
| `PocketText-Regular`       | wght 400, opsz 16                               | body roles                            |
| `PocketText-Medium`        | wght 500, opsz 16                               | label roles, `titleLarge`             |
| `PocketText-SemiBold`      | wght 600, opsz 16                               | `titleMedium`, `titleSmall`           |
| `PocketText-Strong`        | wght 550, opsz 16                               | names and buttons on objects          |
| `PocketText-Pencil`        | wght 450, slnt −10, opsz 16                     | planned words on objects              |
| `PocketDisplay-Round`      | wght 550, ROND 100, opsz 36                     | display and headline roles            |
| `PocketNum-Medium`         | wght 500, ROND 60, opsz 16                      | `amount.body`, `.small`, `.caption`   |
| `PocketNum-SemiBold`       | wght 600, ROND 60, opsz 28                      | `amount.title`, `.display`            |
| `PocketNum-Pencil`         | wght 450, ROND 60, slnt −10, opsz 16            | pencil amounts at body sizes          |
| `PocketNum-PencilLarge`    | wght 550, ROND 60, slnt −10, opsz 28            | pencil amounts at title/display sizes |
| `PocketNum-PencilSemiBold` | wght 600, ROND 60, slnt −10, opsz 28            | planned amounts on objects            |
| `PocketNum-Bold`           | wght 700, ROND 60, opsz 24                      | a pace in its sheet                   |
| `PocketNum-Black`          | wght 900, ROND 60, opsz 24                      | first and last rows of a sheet        |
| `PocketNum-PencilBlack`    | wght 900, ROND 60, slnt −10, opsz 24            | the same, planned                     |
| `PocketHero-SemiBold`      | wght 600, wdth 110, ROND 100, opsz 80           | `amount.hero`, `amount.entry`         |
| `PocketHero-Medium`        | wght 550, wdth 110, ROND 100, opsz 36           | `amount.heroCents`                    |
| `PocketHero-Pencil`        | wght 600, wdth 110, ROND 100, slnt −10, opsz 80 | a planned figure or entry             |
| `PocketHero-PencilMedium`  | wght 550, wdth 110, ROND 100, slnt −10, opsz 36 | its cents                             |
| `PocketKey-Medium`         | wght 500, ROND 100, opsz 28                     | `amount.key`                          |

Tabular figures on Android: `fontVariant: ['tabular-nums']` in React Native; `fontFeatureSettings = "tnum"` in Compose.

`PocketDisplay-Round` replaced `PocketDisplay-Medium` (wght 500, `ROND 0`) in the rebrand (D34); `apps/mobile/src/ui/fonts.ts` maps the display and headline roles to it.

The files are in `apps/mobile/assets/fonts/` with the OFL licence, built by `pnpm brand` ([07-iconography.md](07-iconography.md#asset-files)) and embedded by the `expo-font` config plugin, so each family name is its file name (`fontFamily: 'PocketNum-Pencil'`). Every axis is pinned; text instances use `ROND 0`, `wdth 100`; `PocketDisplay-Round` uses `ROND 100`, `wdth 100`.

Google Sans Flex has no `→` (U+2192), the range arrow in budget month ranges. Android and browsers draw it from the system font. It sits on the baseline like the font's own glyphs; if it ever looks off, use the en dash range (_5 juil. – 4 août_) instead.
