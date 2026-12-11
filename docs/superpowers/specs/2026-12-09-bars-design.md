# Top bar and navigation dock (V2, Dock 2)

**Status:** approved by the owner, 9 December 2026. Plan: [2026-12-09-bars.md](../plans/2026-12-09-bars.md).

**Source:** the _Pocket bars lab_ artifact (claude.ai artifact `7a828077-d542-4059-b39d-9673c8b914c6`, version `1796826737-bb0e`): phone **V2, Dock, revised**, which uses **Dock 2 (Active label)**. Its sections _The dock, second pass_, _V2, ready to specify_ and _Decisions it changes_ hold the numbers below. The _V2 first draft_ phone and Docks 1 and 3 are superseded and are not built.

## Why

The top app bars and the navigation bar were the one layer Pocket never drew: stock Material parts themed with Pocket's colours (D28). The lab found that:

- the month was shown three ways (Home's bar title, a row under the title on Activité and Plan, a dropdown on web, absent on Comptes);
- the chrome took about 45 % of Activité at rest;
- up to five yellow marks sat on one screen;
- the status dot read as a degree sign;
- Add existed on two tabs of four and its FAB covered content;
- labels truncated and icons fell off the bar at 200 % text.

The redesign splits the chrome by meaning: **the header says when (the month), the dock says where, and Add sits beside the dock on every tab.**

## What is decided

| #   | Decision                                                                                                                                                                                                                                                                                                       | Who                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| B1  | Build V2 with Dock 2. The selected tab shows its label beside its icon, and the other three are icon-only targets named for TalkBack.                                                                                                                                                                          | Owner                                              |
| B2  | Activité and Plan keep their page titles. A 56 dp title row with no yellow swipe collapses on scroll, and a sticky month strip sits under it.                                                                                                                                                                  | Owner                                              |
| B3  | Add always means a new expense, including on Plan and Comptes.                                                                                                                                                                                                                                                 | Recommended, no objection                          |
| B4  | The bars become Pocket components (D28 amended). Native behaviour is kept: per-tab state, Android back, TalkBack tabs.                                                                                                                                                                                         | Recommended, no objection                          |
| B5  | Title swipes go from top-level titles. Yellow keeps three jobs: the hero, the current tab and the current month.                                                                                                                                                                                               | Recommended, no objection                          |
| B6  | The status dot goes. Closed: filled `task_alt`. Future: the name in pencil. Current: the highlighter. The words (_clôturé_, _à venir_, _en cours_) go in the month list and the spoken label.                                                                                                                  | Recommended, no objection                          |
| B7  | The sync status moves from an app-bar icon into the header's range line.                                                                                                                                                                                                                                       | Recommended, no objection                          |
| B8  | The way back to the current month is an accessory above the dock (_Revenir à décembre_), shown only while away.                                                                                                                                                                                                | Recommended, no objection                          |
| B9  | Activité's _Période_ chip leaves the month view, because the header already sets the period. It shows (first in the chip row) only while a search or another filter is active, when results cover all months and the month strip hides, so search by date range ([v1 scope](../../spec/04-v1-scope.md)) stays. | Recommended, no objection; amended by this session |
| B10 | Web: below 600 px, the same header and dock. From 600 px up, the rail and sidebar stay, and the page header takes the month heading and capsule.                                                                                                                                                               | Recommended, no objection                          |
| B11 | Built-in choices that only fill gaps the lab left: the sync states other than offline in the range line, the scrolled Home name in `titleLarge` (the lab's 20 sp isn't on the type scale), the web's way back at medium+ and the Android month list sheet.                                                     | This session ([plan](../plans/2026-12-09-bars.md)) |

## Anatomy

### Header, Accueil

```
 ┌──────────────────────────────────────────────┐
 │ Décembre                   ( ‹ │ › )   ⚙    │  66 dp at rest
 │ 5 déc. → 4 janv.                            │
 └──────────────────────────────────────────────┘
```

- **Row:** `size.monthHeader` (66 dp) tall at rest, `space.4` start and `space.1` end, items centred, `space.1half` (6 dp) between the heading, the capsule and the actions.
- **Month heading:** a button that fills the row. It holds the name in `headlineSmall` (24/32), `onSurface`, and the range in `bodySmall` (12/16), `onSurfaceVariant`, under it. Both sit on one line with an ellipsis. Tap opens the month list. A horizontal swipe on the heading (at least 40 dp) steps the month: right is the previous month, left is the next, with `SEGMENT_TICK`. The heading is the page's heading for TalkBack (`header` role on Android, `<h1>` on web).
- **Month capsule:** see [Month capsule](#month-capsule).
- **Actions:** _Réglages_ (`settings`), a standard icon button. Android has no settings screen until Phase 6 (roadmap lane `settings-archive`), so the action joins Accueil there with it; until then the capsule keeps the 16 dp end margin.
- **On scroll** (content under it): the row eases to `size.topAppBarCompact` (56 dp), the name to `titleLarge` (22/28) by scale from its start (drawn in `headlineSmall`, scaled 22 ÷ 24, so it eases with the row instead of jumping), the range hides, and the container turns `surfaceContainer` (`spring.effects.default`). The row grows back at the top.
- **Large text** (font scale above 1.15): two rows. The first holds the name and the actions (56 dp minimum). The second holds the range and the capsule, `space.2` under the first.

### Header, Activité and Plan

```
 ┌──────────────────────────────────────────────┐
 │ Activité                           🔍  ⋮    │  title row, 56 dp, collapses on scroll
 │ Décembre                    ( ‹ │ › )       │  month strip, sticky, ~54 dp
 │ 5 déc. → 4 janv.                            │
 └──────────────────────────────────────────────┘
```

- **Title row:** 56 dp, `space.4` start and `space.1` end. The title is `headlineSmall` `onSurface`, one line, with no highlighter swipe. It is the page heading. Actions are at the end: on Activité, `search`; on Plan, `autorenew` (_Abonnements_) and `more_vert`. A `more_vert` shows only when its menu has items: Activité's and Comptes' have none yet. On scroll (offset > 24 dp) the row collapses to 0 height and fades (`spring.effects.default`). Its actions go with it, and they come back at the top. On web the row scrolls away with the page and fades past 24 px, which looks the same: the strip sticks at the top either way.
- **Month strip:** sticky (it stays when the title row has collapsed), min 54 dp, `space.4` start and end (the capsule ends on the 16 dp keyline; the lab's 8 dp end read as cramped against the page's margins), `space.1half` bottom, items centred, `space.2` gap, wrapping. It holds the month heading (name `titleMedium` 16/24, range `bodySmall`), which grows, and the capsule at the end of the row. The capsule wraps under the name only when the name and range don't fit (200 % text, long month names). Tap, swipe and states are as on Accueil.
- The container is `surface` at rest and `surfaceContainer` once content scrolls under the strip.
- Activité's filter chips (_Ligne_, _Étiquette_, _Compte_, _Type_) stay the first row of the scrolled content, under the header. _Période_ joins them, first, only while a search or another filter is active (B9).

### Header, Comptes

- One 66 dp row: the title _Comptes_ (`headlineSmall`, heading), with _Soldes au 10 déc._ under it (`bodySmall`, `onSurfaceVariant`), and _· hors ligne_ appended when offline. `more_vert` joins the end when Comptes has menu items (none yet). There is no capsule, because balances aren't monthly.

### Month states (heading and strip)

| Month            | Name                                                                                                                                                                                                                                       | Spoken (title button)                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Current          | `onSurface` with the **highlighter swipe** under it: `pocket.highlight`, from 44 % of the line height to 98 %, 3 dp overhang each side, skewed −10°, rotated −1.2°, radius 3 dp. A state: it doesn't draw in, and it moves with the month. | _Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois._   |
| Closed           | `onSurface`, then `task_alt` **filled**, 18 dp, `pocket.ink`, `space.1half` after the name                                                                                                                                                 | _Octobre, du 5 octobre au 4 novembre, clôturé. Choisir un mois._     |
| Past, not closed | `onSurface`, no mark                                                                                                                                                                                                                       | _Novembre, du 5 novembre au 4 décembre. Choisir un mois._            |
| Future           | In **pencil**: `pocket.pencil`, oblique −10° (Pocket's pencil style)                                                                                                                                                                       | _Janvier 2027, du 5 janvier au 4 février, à venir. Choisir un mois._ |

The range line is `5 déc. → 4 janv.` (none for a calendar month), followed by the sync segment when there is one (see [Sync status in the range line](#sync-status-in-the-range-line)). The 8 dp status dot is removed from the month switcher and the month list. The year grid's month headers (Phase 5) keep theirs.

The note lines under the switcher stay as the first line of the content: _Mois à venir : seulement le plan._ and _Modifié après clôture : −12 €_ (pocket-components § Month switcher).

### Month capsule

**Changed in owner round 2 (11 December 2026).** The capsule below is replaced by two separate **month keys**: each `size.monthCapsuleButtonWidth` × `size.monthCapsuleButtonHeight` (44 × 38 dp), `space.1half` (6 dp) apart, `corner.medium`, container `pocket.field`, chevron 24 dp `onSurface`, on a `pocket.pressBaseKey` press base 3 dp below (`pressLook` variant `key`); pressed, a key moves down onto its base; disabled, it goes flat with no base. The border, the divider and `size.monthCapsule`'s use here go (the token stays for the back-to-now accessory); everything else in the header is unchanged. The current design is in [Month switcher](../../design/components/pocket-components.md#month-switcher) (D40, [round 2 plan](../plans/2026-12-11-owner-test-round-2.md#item-8-the-month-arrows-option-a-two-keys)). The bullets below are the 9 December design, kept as approved.

- 40 dp tall, `corner.full`, `pocket.object`, 1 dp `outlineVariant` border.
- Two icon targets, each 44 × 38 dp (`size.monthCapsuleButtonWidth` × `size.monthCapsuleButtonHeight`), extended to 48 dp by the hit slop: `chevron_left` (_Mois précédent_) and `chevron_right` (_Mois suivant_), 24 dp, `onSurface`.
- A 1 × 20 dp `outlineVariant` divider sits between the two targets.
- At either end of the range, the chevron is disabled at 38 %. Each step is a `SEGMENT_TICK`, and the content slides with shared axis X as before.

### Sync status in the range line

Android (Home, Activité, and Comptes' subtitle). It is a segment at the end of the range line, after `·`, with a 14 dp icon in `onSurfaceVariant` (`error` when failed):

| State                    | Segment                                 | Tap                                            |
| ------------------------ | --------------------------------------- | ---------------------------------------------- |
| Online, nothing pending  | none                                    |                                                |
| Offline, queue empty     | `cloud_off` _hors ligne_                | nothing (it is text)                           |
| Offline, queue not empty | `cloud_off` _hors ligne · 2 en attente_ | opens _Pas encore envoyées_                    |
| Sending (over 300 ms)    | `sync` _envoi…_                         | nothing                                        |
| Failed after retries     | `sync_problem` _3 non envoyées_         | opens _Pas encore envoyées_ (with _Réessayer_) |

The segment is part of the heading's spoken label (_…, hors ligne. Choisir un mois._). The polite announcement on a state change is kept. On a month tab the segment is on the heading's second line, so it never takes an action slot. Web compact shows _· hors ligne_ while offline and keeps its offline banner, because the banner says that changes aren't saved.

### Dock

```
  ┌───────────────────────────────────────┐  ┌──────┐
  │ (⌂ Accueil)   🧾     ✎      👛        │  │  +   │   dock 64 dp · Add 56 dp
  └───────────────────────────────────────┘  └──────┘
  16 dp                                   8 dp       16 dp
```

| Part          | Value                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Position      | Floating over content. `space.4` side margins. Bottom edge `space.4` above the bottom inset (the gesture bar).                                                                                                                                                                                                                                                                        |
| Container     | `size.dock` (64 dp) tall, `corner.full`, takes the width left by Add. Light: `pocket.object`. Dark: `surfaceContainerHigh`.                                                                                                                                                                                                                                                           |
| Elevation     | Level 1 (1 dp; web `webShadowLight.level1`, dark `0 1px 2px rgb(0 0 0 / .35)`) plus a 1 dp inside hairline: `outline` at 22 % (light), `onSurfaceVariant` at 10 % (dark).                                                                                                                                                                                                             |
| Inner padding | `space.1` (4 dp) start and end for the tabs. The selected pill is inset 12 dp from every edge of the dock, (64 − 40) ÷ 2: a selected first or last tab takes 8 dp more on its edge side (spacing pass: Accueil's and Comptes' pills sat 4 dp from the edge).                                                                                                                          |
| Selected tab  | A `size.dockIndicator` (40 dp) tall pill, `corner.full`, `pocket.navIndicator`, with 12 dp start and 16 dp end padding. It holds the icon `FILL 1` in `pocket.onNavIndicator`, then `space.1half` (6 dp), then the label in `labelMedium`, weight 600, `pocket.onNavIndicator`. The label's font scale is capped at 1.15. Above 1.15 the padding is 10 / 12 dp and the gap `space.1`. |
| Other tabs    | Icon-only targets that share the rest of the width equally, 48 dp wide where the width allows and never under 44 dp, with a hit slop that keeps each target 48 × 48 dp (like the month capsule's 44 dp targets), 48 dp tall. The icon is `FILL 0`, weight 500, `onSurfaceVariant`.                                                                                                    |
| Press         | 10 % `onSurface` state layer on the target (`corner.full`), with a ripple on Android.                                                                                                                                                                                                                                                                                                 |
| Switching     | The pill moves to the new tab: width and position on `spring.spatial.fast`, icon fill on `spring.effects.default`. Destinations fade through, with no slide and no haptic.                                                                                                                                                                                                            |
| Reselect      | Tapping the current tab scrolls its list to the top. If it's already at the top, a second tap on Accueil returns to the current month. On web, a tab showing a detail (a transaction on Activité, a line or the archived lines on Plan) goes back to its list first, keeping the month and the filters; Android's details are pushed screens, under which the dock hides.             |
| Accessibility | The dock is a `tablist`. Each tab is a `tab` with `selected`, named with its label (_Activité, onglet, 2 sur 4_). A long press on an icon-only tab shows its name as a plain tooltip. Web: `<nav aria-label="Navigation principale">` with links, `aria-current="page"`.                                                                                                              |

At 360 dp the dock is 264 dp wide (360 − 2 × 16 − 56 − 8). The selected pill takes 84 to 118 dp, and the other three tabs take 44 to 59 dp each (44 only with a selected end tab and a long label, at 360 dp).

### Add

- The [Add button](../../design/components/pocket-controls.md#add-button), always the 56 dp brand pocket (never extended). It sits on its 3 dp press base, `space.2` after the dock, and its face is centred vertically on the dock's centre line.
- It shows on all four tabs and opens Add for a new expense. On Android it is hidden on pushed screens, because the tabs sit under the root stack. On web compact it is hidden where Add is already open (`/add`) and in full-screen forms.
- Named _Ajouter une dépense_, with a long-press tooltip. It comes after the dock in the focus order.

### Back-to-now accessory

- A 40 dp tonal pill: `primaryContainer`, with `onPrimaryContainer` content. `undo` (20 dp), `space.1half`, then _Revenir à décembre_ in `labelLarge`. Padding is 12 dp start and 16 dp end, with level 1 elevation.
- It is centred horizontally on the screen, `space.3` (12 dp) above the dock's top edge.
- It shows only on Accueil, Activité and Plan while they show a month other than the current one. It rises in on `spring.spatial.fast` (fade and 10 dp up) and goes back the same way.
- Snackbars stack above it, or above the dock when it's hidden.
- **Large text (Android):** the label's font scale is capped at 1.15, as the dock's is, so at 200 % the pill stays about 200 dp wide; the spoken label is unchanged. At rest it may still cover the bottom of the content above the dock, like any floating bar; scrolling clears it (owner, 11 December 2026, [gaps after round 2](../plans/2026-12-11-owner-test-round-2.md#gaps-closed-after-the-ship-11-december)).

### Scroll-edge fade

- A gradient behind the dock, Add and the accessory, over content: from transparent at the top to the page colour (`surface`) at 62 %, then solid down to the screen's bottom edge.
- `size.scrollEdgeFade` (132 dp) tall, no blur, no pointer events.

### Scroll bar (Android)

- A screen's scroll bar shows only once the person drags, and hides again when the screen loses focus. Android awakens it whenever a scroll view comes into sight, which flashed it on every tab visit.

### Content padding

- The scroll content's bottom padding is the bottom inset + `space.4` + `size.dock` + `space.6`, so the last row clears the dock by 24 dp.
- While the accessory shows, it adds `space.3` + 40 dp.

### Web

- **Compact (< 600 px):** the same header and dock as Android, built in HTML and CSS. The sticky header is `position: sticky`. The dock, Add, accessory and fade are `position: fixed`. The bottom bar and the extended FAB go. The _Télécharger l’app Android_ link stays at the end of the page, above the dock's padding.
- **Compact at 200 % text (under 284 CSS px, a phone with its text doubled):** web zoom shrinks the layout width, unlike Android's font scale, so two fallbacks apply (spacing pass). Accueil's header gives the name the whole first row and puts the capsule and the actions on the second. Add wraps above the dock's end, 12 px up, and the dock takes the full width between its 16 px margins. Its icon tabs may drop under 44 px there, with the touch target kept at 48 px, and the selected pill shows its icon alone. The accessory, the snackbar and the content's bottom padding rise by Add's line (64 + 12 px). The dock never scrolls sideways.
- **Medium and up (≥ 600 px):** the rail (600 to 839) and sidebar (840+) stay as they are.
  - The page header takes the month heading in `headlineLarge` with the range under it in `bodyMedium`, and the capsule at the end of the heading's row, before the actions.
  - On Activité and Plan, the page title (`headlineLarge`, no swipe) stays first, and the month row (name `titleLarge` + range + capsule) comes under it.
  - Away from the current month, the month row ends with the text button _Revenir à décembre_, because there is no dock to carry the accessory.
  - The rail's and sidebar's Add buttons are unchanged.
- **The month list** (title tap) is unchanged on web: a bottom sheet at compact and a popover listbox at medium and up. It loses the dot and keeps _Clôturé_ / _À venir_ / _En cours_ as words.

### Android build

- Replace `NativeTabs` with expo-router's JS `Tabs` (`@react-navigation/bottom-tabs` under it), with `tabBar={(props) => <Dock …/>}`, `headerShown: false`, `animation: "fade"`, and lazy screens. Read `apps/mobile/AGENTS.md` and the SDK 58 docs first.
- Pushed routes (Add, line, transaction, subscriptions, setup) stay on the root stack, so the dock and Add hide under them, and Android back pops them.
- The header is React Native (`Screen` grows `monthHeading` and `titleRow` variants). Detail screens keep the Compose small `TopAppBar` for now.
- The dock, Add, accessory and fade live in the tab bar component, positioned absolutely, so every tab gets them. A context tells screens the bottom chrome height (content padding, snackbar offset) and whether the accessory shows.
- **The month list sheet** (_Choisir un mois_) is new on Android: a Compose modal bottom sheet. It lists months newest first, opened at the selected one. Each row has the name (highlighter fill on the current one, pencil for future ones) and the dates under it, with _Clôturé_ / _À venir_ / _En cours_ at the end. _Revenir à ce mois-ci_ sits at the top while away. Choosing a month closes the sheet.

## Tokens (added to `tokens.json`)

| Token                           | Value | Use                                        |
| ------------------------------- | ----- | ------------------------------------------ |
| `size.dock`                     | 64dp  | Dock height                                |
| `size.dockIndicator`            | 40dp  | Selected tab pill height                   |
| `size.monthHeader`              | 66dp  | Accueil's and Comptes' header row at rest  |
| `size.topAppBarCompact`         | 56dp  | Accueil's header on scroll; the title row  |
| `size.monthStrip`               | 54dp  | Activité's and Plan's month strip, minimum |
| `size.monthCapsule`             | 40dp  | Month capsule height; the accessory height |
| `size.monthCapsuleButtonWidth`  | 44dp  | Capsule target width                       |
| `size.monthCapsuleButtonHeight` | 38dp  | Capsule target height                      |
| `size.scrollEdgeFade`           | 132dp | Fade behind the dock                       |
| `space.1half`                   | 6dp   | Dock pill gap; header gaps                 |

`size.navigationBar`, `size.navIndicatorWidth` and `size.navIndicatorHeight` stay for the web rail. `size.statusDot` stays until no code reads it.

## Strings (added to 09-content)

- _Revenir à [mois]_ (the accessory and the web's medium+ text button; _[mois]_ is the current month in lower case, as _Revenir à décembre_).
- _Soldes au [date courte]_ (Comptes' subtitle, as _Soldes au 10 déc._).
- Range-line sync segments: _hors ligne_, _hors ligne · [n] en attente_, _envoi…_, _[n] non envoyées_ (singular _1 non envoyée_).
- Spoken: _à venir_ for a future month in the switcher's label.
- The spoken label of a dock tab is its label. The tooltip is the label.

## Acceptance

Checked on the emulator (360 dp and 411 dp) and on the web at 375 and 1280 px:

1. **Spacing against the lab.** The header's row heights and gaps, the dock's centre aligned with Add's face centre (± 1 dp), 12 dp from the accessory to the dock, the content's last row clearing the dock by 24 dp, and 16 dp side margins.
2. **360 dp.** No target under 48 dp. Labels and the month name are not cut.
3. **200 % text.** Accueil's header uses two rows, the strip wraps the capsule under the name, and the dock keeps one layout with the label capped.
4. **Dark mode.** The dock is `surfaceContainerHigh` and visible against the page, and the hairline shows.
5. **Offline.** The range line shows _· hors ligne_, and Comptes' subtitle too.
6. **Past, closed and future months.** The check, pencil and highlighter show, the accessory appears away from now, and a second tap on Accueil returns.
7. TalkBack reads _Accueil, onglet, 1 sur 4, sélectionné_ and the heading's spoken label. A long press on an icon tab shows its tooltip.
8. Tapping the current tab scrolls to the top, and Android back from a pushed screen returns to the same tab and scroll position.
