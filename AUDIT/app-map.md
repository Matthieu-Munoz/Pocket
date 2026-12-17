# Pocket front end: map

What exists on 17 December 2026 (`main` at `03e204f2`), web (`apps/web`) and Android (`apps/mobile`), with each item's audit status. Built from three read-only mapping passes (web, Android, design system) and the screenshot tours. Status: **audited** (looked at in code and on screen), **fixed** (a finding on it was fixed), **deferred** (a finding left for a reason, see [findings.md](findings.md)), **n/a** (dev only / redirect).

Locked prototypes: [docs/design/prototypes](../docs/design/prototypes/README.md). "Built to lock" says whether the screen in the app is the locked design or an older one.

## 1. Design system: one source of truth

| Kind | Source | Web | Android | Single source? |
| --- | --- | --- | --- | --- |
| Colour palettes and roles | `packages/tokens/scripts/palette.ts` → `docs/design/tokens.json` | `packages/tokens/css/tokens.css` (`@theme`, `--color-*`) | `packages/tokens/src/theme.ts` → `ui/theme-map.ts`, `useTheme()` | Yes (`pnpm verify` fails on a stale or hand-edited token). Drift: 8 hex in `ui/plan/plan.css`, Android `SHEET_SCRIM` 0.47 vs token 0.32 |
| Type scale, amount styles, fonts | `tokens.json typography.*` | `--text-*`, `@utility text-*` in `globals.css` | `type`, `ui/fonts.ts` | Mostly. The object button label (15/20, 550) is in docs and `globals.css` but not a token; Android repeats `fontSize: 15`. Web: 91 arbitrary `text-[…]`, 41 raw `font-size`; Android: 54 raw `fontSize` |
| Spacing | `tokens.json space.*` | Tailwind's 4 px scale (documented in 11-platforms) | `space[n]` | Two that agree by convention |
| Fixed sizes | `tokens.json size.*` | `--spacing-<size>` | `size.*` | Yes |
| Radii | `tokens.json corner.*` | `--radius-*` | `corner.*` | Yes; 26 raw radii on each app |
| Elevation, shadows | `tokens.json elevation.*`, `webShadowLight.*` | `shadow-level1..4` | elevation levels | Yes; 17 raw `box-shadow` in web CSS |
| Motion | `tokens.json motion.*` + `docs/design/motion` catalogue | `--duration-*`, `--easing-*` | `motion.*` springs | Yes (`pnpm motion:check`) |
| Breakpoints | `tokens.json breakpoint.*` (600 / 840 / 1200 / 1600) | `medium:`, `expanded:` … | compact only | Yes; some CSS modules use raw `1200px` media queries |
| Icons | `size.icon*`, `icon.*` | `@utility icon` | `Icon.tsx` | Yes |
| z-index | none (a table in 04-layout § Layers) | magic numbers (51) | 3 | No source |

Enforced automatically: token regeneration diff (verify), `packages/tokens` tests (roles, Tailwind defaults removed, contrast), web `globals.test.ts`, `objects-css.test.ts`, `tokens-usage.test.ts` (ui/system, ui/pocket, app/kit only), Android `kit-literals.test.ts` (ui root, system, pocket, bars, splash only). Not enforced: web CSS modules and screen folders, Android feature folders.

The owner's rules for every screen ([prototypes README](../docs/design/prototypes/README.md#the-owners-rules-for-every-screen)) are the review bar for every screen below.

## 2. Web routes

| URL | Screen | Prototype | Built to lock | States | Status |
| --- | --- | --- | --- | --- | --- |
| `/` | `ui/home/home-screen.tsx` | Home | yes | skeleton, failed, before setup, offline banner | audited |
| `/activity` | `app/(app)/activity/activity-screen.tsx` | Activité | yes | skeleton, empty month, search empty | audited |
| `/add` (page and `@modal/(.)add` dialog) | `ui/add/add-screen.tsx` | (Home's +) | n/a | not found, offline; loading fallback blank | audited |
| `/plan` (`?line`, `?panel=split/provision/groups`, `?archived`) | `app/(app)/plan/plan-screen.tsx`, `ui/plan/*` | Plan | yes | skeleton, no line selected, archived empty | audited |
| `/subscriptions` | `ui/subscriptions/subscriptions-screen.tsx` | Abonnements | yes | skeleton, none yet | audited |
| `/accounts`, `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]` | `ui/accounts/comptes-screen.tsx`, `comptes-detail.tsx` | Comptes | yes | skeleton, empty rows, bad id → 404 | audited |
| `/ahead` (`/ahead/year` redirects to `#lines`) | `ui/ahead/ahead-content.tsx` | À venir | yes | inline skeleton, no plan | audited |
| `/reports` | `ui/reports/reports.tsx` | Rapports | **no** (6/12-month report and month-by-group; the lock is not built) | skeleton, empty | audited |
| `/close/[month]` | `ui/close/close-screen.tsx` | Clôture | **no** (step design; the slip design is not built) | loading, not over, close first, closed summary, offline note | audited |
| `/check-in` | `ui/checkin/checkin-screen.tsx` | Point de la semaine | **no** (sections design) | loading, nothing spent / to tidy / due | audited |
| `/settings` | `ui/settings/settings-screen.tsx` | — | n/a | no loading state (skeleton unused) | audited |
| `/phrase`, `/phrase/kit` | `keys/phrase.tsx` | — | n/a | — | audited |
| `/setup/{start-day,accounts,pots,groups,lines,already}` | `app/setup/steps/*` | — | n/a | step skeleton, error, offline | audited |
| `/connexion`, `/unlock?etat=retire`, `/appareil`, `/confidentialite`, `/compte/supprimer` | public pages | — | n/a | — | audited |
| `/kit` | dev gallery (404 in production) | — | n/a | — | n/a |
| 404 / 500 | `app/not-found.tsx`, `ui/pocket/server-error.tsx` | — | n/a | — | audited |

Shell: `(app)/layout.tsx` (snackbars, key gate, first-run gate, `NavigationShell`: sidebar ≥ 840 px, rail 600–839 px, dock < 600 px; `OfflineBanner`; screen arrival). Headers: `ui/bars/month-header.tsx` (Home, Activité, Plan), `title-header.tsx` (Comptes), `ui/system/top-app-bar.tsx` (À venir, Rapports, Abonnements, Réglages).

### Web dialogs, sheets and menus

Add (route modal, own `<dialog>`), line picker, emoji picker (own `<dialog>`), _Tester un achat_ (`purchase-test.tsx`), Home's account / bill / cover sheets, `ObjectSheet` (À venir project, Activité split, Abonnements), month list (own `<dialog>`), Comptes' account / pot / archived dialogs and archive confirm, Plan's line editor, group editor, instalment, set-aside, overrides, discard, move, validate, reopen month, leave guard, start day, default account select, sign-out / delete account / delete local data, device rename / revoke, change words, turn sync off, delete unsent, setup's four local dialogs, overflow menus on Activité, Plan, Comptes. Snackbar (31 users). Five separate native `<dialog>` wrappers.

## 3. Android routes

| Route | Screen | Prototype | Built to lock | States | Status |
| --- | --- | --- | --- | --- | --- |
| `/` (tab) | `ui/home/HomeScreen.tsx` | Home | yes | loading, before setup, offline + retry, large font | audited |
| `/activity` (tab) | `ui/activity/ActivityScreen.tsx` | Activité | yes | skeleton, offline + retry, large font | audited |
| `/plan` (tab) | `ui/plan/PlanScreen.tsx`, `PlanBoard.tsx` | Plan | yes | skeleton, error, offline | audited |
| `/plan?view=ahead` | `ui/ahead/AheadScreen.tsx`, `Forecast.tsx` | À venir | yes | skeleton, no plan, save error | audited |
| `/plan?view=subscriptions` and `/subscriptions` | `ui/subscriptions/SubscriptionsScreen.tsx` | Abonnements | yes | skeleton, save error | audited |
| `/accounts` (tab, `?loan=`) | `ui/accounts/ComptesList.tsx` | Comptes | yes | skeleton, empty, error + retry | audited |
| `/accounts/[id]`, `/pots/[id]` | `ui/accounts/ComptesDetail.tsx` | Comptes | yes | error | audited |
| `/accounts/new`, `/accounts/[id]/edit`, `/pots/new`, `/pots/[id]/edit`, `/accounts/archived` | `ui/accounts/AccountForms.tsx`, `ArchivedScreen.tsx` | — | n/a | form errors | audited |
| `/loans/[id]` | redirect to `/accounts?loan=` | — | n/a | — | n/a |
| `/activity/history`, `/line/[id]`, `/transaction/[id]`, `/after-close/[month]` | `ui/activity/*` | Activité | n/a | skeleton, not found, offline | audited |
| `/add` | `ui/add/AddScreen.tsx` | (Home's +) | n/a | offline snackbar, leave guard | audited |
| `/check-in` | `ui/checkin/CheckInScreen.tsx` | Point de la semaine | **no** (sections design) | skeleton | audited |
| `/close/[month]` | `ui/close/CloseScreen.tsx` | Clôture | **no** (step design) | loading, not found, nothing to close, offline | audited |
| Rapports | none | Rapports | **no** (web only in v1 scope; Android is an open owner question) | — | deferred |
| `/plan/line/[id]`, `/plan/group/[id]`, `/plan/groups`, `/plan/archived`, `/plan/instalment/new`, `/plan/set-aside/new` | `ui/plan/*` | Plan | n/a | not found, form errors, leave guard | audited |
| `/settings` | `ui/settings/SettingsScreen.tsx` | — | n/a | offline rows | audited |
| `/setup/[step]` | `ui/setup/SetupScreen.tsx` | — | n/a | error | audited |
| `/sign-in`, `/revoked`, `/first-run`, `/migration`, `/phrase`, `/pair`, `/pair/scan`, `/pair/words`, `/devices`, `/restore`, `/sync/upload`, `/sync/off/[step]`, `/sync/elsewhere` | `ui/account`, `keys/screens`, `safety`, `sync-mode` | — | n/a | per screen | audited |
| `/kit`, `/dev/*` | dev only | — | n/a | — | n/a |

Shell: root stack with sign-in gate, lock overlay, snackbar host, splash; tabs with `BottomChrome` (dock + Add button). Headers: `ui/bars/Headers.tsx` (Home, month strip for Activité and Plan, title for Comptes); pushed screens use `Screen` with the native top app bar.

### Android sheets, dialogs and menus

All native (Expo UI inside `PocketHost`): `InfoSheet`, `FormSheet` (lives in `ui/plan` but is app-wide), Add's sheets, discard dialog, Home's sheets, _Tester un achat_, validate, move, override, group editor, Plan's _Ligne_ sheet, overflow menus, plan dialogs, Comptes sheets and detail menu, transaction menu and editor, _Noté deux fois ?_, À venir and Abonnements forms, close dialogs, month list sheets, sync sheet, start day, account dialogs, key dialogs, sync-mode dialogs, reminders, update dialog, date and time pickers, select menus, tooltips, snackbar. Pocket-drawn: the lock screen and the + hold menu.

## 4. Shared components

| Layer | Web | Android |
| --- | --- | --- |
| Controls (`ui/system`) | button, icon button, add button and second action, text field family (text, money, select, dialog select, date, search, notes), chip, segmented buttons, checkbox, radio group, switch, menu, dialog, snackbar, tooltip, top app bar, navigation shell, progress, pocket shape, cross-fade, screen arrival | Screen, Button, IconButton, Icon, PocketHost, InfoSheet, SheetHeader, BottomBar, AmountField, TextField, FieldFrame, NotesField, SearchField, SelectField, DateField, SegmentedButtons, RadioGroup, Checkbox, Switch, Chip, Pressable, RingPressable, PressBase, FocusRing, ProgressFill, PocketShape, Refreshable, Tooltip, AddButton, AddButtonSecond, Snackbar |
| Objects (`ui/objects`) | pocket pager, figure, slip stack, spending bar, ticket, level card, pace row, account path, filled pocket, account rows, amount entry, sheet keypad, sheet rows, object sheet, purchase sheet | Pocket, SlipStack, SpendingBar, Ticket, FilledPocket, LevelCard, PaceRow, AccountPath, PocketAccountRows, FigureButton, AmountEntry, SheetKeypad, SheetRows, SourceBar, ChoiceStrip, SlantedLevel, Unfold, FadedHatch, Dashes, Odometer |
| Pocket parts (`ui/pocket`) | money text, empty state, result strip, budget rows, total row, line bar, leave guard, offline banner, month list, move dialog, validate dialog, server error | MoneyText, EmptyState, BudgetRows, LabelAmountRow, LineBar, MoveSheet, ValidateSheet, Overspend, ResultStrip, TotalRow, PocketMark |
| Bars (`ui/bars`) | month header, title header, dock, pending badge | BottomChrome, Dock, CountBadge, Headers, MonthCapsule, MonthHeading, MonthNote, MonthListSheet, HeaderEdge |

Duplicates found by the map (each judged in [findings.md](findings.md)): web — setup's own account and pot dialogs, two `form-errors.ts`, four bar implementations, five `<dialog>` wrappers, the `MonthsStore` layout copied five times, `plan-screen.tsx` and `activity-screen.tsx` under `app/`; Android — two amount entries and two keypads (Add's and the sheets'), `ConfirmDialog` twice, three `AccountSheet` and two `PotSheet` names, five dropdown menu builds, local pull-to-refresh and retry buttons in Home and Activité, `FormSheet` / `FormError` app-wide but under `ui/plan`.

## 5. Flows

| Flow | Web | Android | Status |
| --- | --- | --- | --- |
| Add an expense | + (sidebar / rail / dock) or `/add?line=` / `?pot=` → Add dialog → save → back | + or deep link → `/add` amount → what → save → snackbar with undo | audited |
| Edit / delete an expense | `/activity?tx=` → editor (pane or page) → menu | row swipe or `/transaction/[id]` → editor or `/add?edit=` | audited |
| Plan a line | Plan _Ligne_ menu → `?line=new` → line editor; `?panel=split / provision / groups` | Plan _Ligne_ sheet → `/plan/line/new` | audited |
| Close a month | Home slip → `/close/<month>` → steps → closed summary → reopen | Home slip → `/close/[month]` | audited |
| Weekly check-in | Home slip → `/check-in` | Home slip → `/check-in` | audited |
| Pots, accounts, loans | Comptes + menu → dialogs; pot page − / + / _Viser_; loan in place | Comptes → forms, pot page, loan in place | audited |
| Subscriptions | nav or line editor → `/subscriptions` → row → line editor | Plan menu → `?view=subscriptions` or `/subscriptions?from=` | audited |
| Setup | first-run gate → six steps | Home empty state → `/setup/[step]` | audited |
| Sign-in, unlock, pairing, phrase | `/connexion` → key gate → unlock (code, 12 words) → first sync | `/sign-in` → first run / pairing / migration | audited |
| Settings, export, sync, devices | `/settings` sections | `/settings`, `/devices`, `/sync/*`, `/restore` | audited |

## 6. Navigation targets

Every web and Android link target resolves to a route, except those listed as findings: web `"/pair"` in `first-run-gate.tsx`, `/ahead#loan-<id>` and `/ahead#pot-<id>` (no such anchors), `/ahead?month=` (ignored), and Android's `openLoan` pushing the `/loans/[id]` redirect stub.
