# System: Réglages, setup, keys, platform hooks, forms (SY)

Read on `c8c7cebf`, both apps, code only: nothing was run on a device or in a browser. Paths are short: `web/` = `apps/web/src/`, `mob/` = `apps/mobile/src/`, `cmd/` = `packages/shared/src/commands/`. "both" = web and Android.

## Réglages

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-01 | *Début du mois* | Press the row, change the day | Dialog, live sentence, confirm (`web/ui/settings/start-day-dialog.tsx:36`) | Sheet, live sentence, confirm (`mob/ui/settings/StartDaySheet.tsx`) | Same | there | – | – |
| SY-02 | *Compte par défaut* | Press, choose | Select (`web/ui/settings/settings-screen.tsx:317`) | Menu on the row (`mob/ui/settings/AccountSelectRow.tsx:23`) | Same | there | – | – |
| SY-03 | *Repartir de tes soldes d’aujourd’hui* | Press; open in a tab | Real link (`settings-screen.tsx:126`) | Row (`SettingsScreen.tsx:251`) | Same | there | – | – |
| SY-04 | *Rappels* | Turn on, change day and time | One sentence, no switch (`settings-screen.tsx:172`) | Switches, `TimeDialog`, `WeeklySheet`, *Autoriser* (`mob/notifications/RemindersSection.tsx:97-227`) | Reminders are the phone's | there | – | – |
| SY-05 | A reminder change that fails to save | See that it failed | – | Error swallowed (`RemindersSection.tsx:196`) | The usual failure snackbar | build: every other write says so | L | S |
| SY-06 | Sync line, changes waiting (*3 non envoyées*, *3 en attente*) | Press it to see or retry | Plain text under a switch (`web/keys/sync-section.tsx:62`) | Plain text under a switch (`mob/keys/index.tsx:142`) | Opens *Pas encore envoyées* with *Réessayer* | build: the status names a problem and gives no next action | H | M |
| SY-07 | *Synchronisé à 14:32* | Press to sync now | Not shown | Text (`SettingsScreen.tsx:181`) | – | no: sync runs by itself; SY-06 covers failure | – | – |
| SY-08 | *Exporter en CSV / JSON* | Press, offline too, retry | `web/ui/settings/export-section.tsx:28` | `SettingsScreen.tsx:145-160`, *Ouvrir*, *Réessayer* `:331-338` | Same | there | – | – |
| SY-09 | *Confidentialité* | Read it from Réglages | Link (`settings-screen.tsx:205`) | Only on the sign-in screen (`mob/ui/account/SignInScreen.tsx:135`) | A link in Réglages' footer | build: parity; signed in, there is no way to it. Adds one line to the footer | M | S |
| SY-10 | Account rows offline | Learn why they are grey | Grey, no reason (`web/ui/settings/list-row.tsx:52`, used `account-section.tsx:117-140`) | *Disponible en ligne* (`mob/ui/account/AccountSection.tsx:175-184`) | *Disponible en ligne* under the row | build: patterns.md:48 asks for it | M | S |
| SY-11 | Google account name, address | Press it | Text (`account-section.tsx:105`) | Text | – | no: nothing to change here; Google owns it | – | – |
| SY-12 | *Se déconnecter*, *partout*, *Supprimer mon compte* | Do it, keep unsent changes | Pushes, counts, asks SUPPRIMER, offers the export (`account-section.tsx:191-330`) | Same rules (`AccountSection.tsx:163-185`) | Same | there | – | – |
| SY-13 | Version row | Check, install, retry | APK link in the sidebar and here below 600px (`settings-screen.tsx:180`) | `mob/update/VersionRow.tsx:92` | Same | there | – | – |
| SY-14 | *Repartir de zéro* | Erase and start over, sync on | Not built (no match in code) | Not built; only *Recommencer* on a phone with no copy (`mob/sync-mode/ElsewhereScreen.tsx`) | sync.md:39, settings.md:82 | no: dropped by the owner on 23 December. documented, never built, erases every device, adds a red row. Build it or drop it from the docs (PA-09) | M | L |
| SY-15 | *Verrouiller Pocket* | Turn on with no screen lock | – (Android only) | Says so and opens Android's settings (`mob/safety/LockParts.tsx`, `SecuritySection`) | Same | there | – | – |
| SY-16 | Backup rows, sync off | Save, see the date, restore | – (a browser is never the only copy) | `mob/safety/BackupParts.tsx:99-121` | Same | there | – | – |
| SY-17 | *Sauvegarde chiffrée* (date row) | Press the date | – | Not pressable (`BackupParts.tsx:104`) | – | no: *Sauvegarder maintenant* is the next row | – | – |
| SY-18 | *Changer mes mots* offline | Learn it needs a connection | Button grey, no reason (`sync-section.tsx:92-100`) | Enabled, then fails with a snackbar (`mob/keys/index.tsx:155`) | Disabled with *Disponible en ligne* | build: patterns.md:48 | L | S |
| SY-19 | Groups, lines, accounts, tags from Réglages | Manage them here | None | None | – | rejected: settings.md, "managed where they live, not here" | – | – |

## Appareils

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-20 | *Renommer* | Type, press Enter | Enter does nothing: no `<form>`, save on click only (`web/keys/devices-section.tsx:270-297`) | *Enregistrer* in the dialog (`mob/keys/dialogs.tsx:41`) | Enter saves | build: every other web dialog does it | M | S |
| SY-21 | *Renommer*, empty name | Save with nothing typed | Sent as typed, not trimmed; the server answers (`:261`) | Button off when empty (`dialogs.tsx:78`) | Trim; say the name is missing | build, with SY-20 | L | S |
| SY-22 | *Renommer* offline | Keep the typed name | Button off, dialog open | Dialog closes, the name is lost, *Disponible en ligne* at the page's bottom (`mob/keys/screens/DevicesScreen.tsx:122-127`) | Dialog stays, message in it | build | L | S |
| SY-23 | Device row | Press, right click | Row dead, ⋮ only (`:171-215`) | Press opens the sheet (`DevicesScreen.tsx:143`) | Web: right click opens the same menu | build, only if the wave adds right click to lists | L | S |
| SY-24 | *Retirer*, *perdu ou volé* | Remove, change the key | `:91-126` | `DevicesScreen.tsx:100-120` | Same | there | – | – |
| SY-25 | The new device after a scan | See it in the list | Reloads after its own changes only (`:109`, `:225`) | List loads on mount only; the scanner comes back to a stale list (`DevicesScreen.tsx:57`, `:150`) | pairing.md:92 "the new row" | build: bug B1 | H | S |
| SY-26 | *Appareils · 2* in Réglages | See the right count | Not a count | Read once on mount (`mob/keys/index.tsx:58-60`) | Right after an add or a removal | build, with SY-25 | L | S |
| SY-27 | List offline | See the devices | *Disponible en ligne* if never read (`:159`) | Only the note | devices.md: "the list from the last sync" | build: keep the last answer | L | S |

## Étiquettes

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-28 | Add or take off a tag on an operation | Enter, comma, press the chip | `web/ui/add/tags-field.tsx:82-110` | `mob/ui/activity/TransactionEditor.tsx:632-672` | Same | there | – | – |
| SY-29 | Rename a tag | Fix a typo everywhere | Nowhere: tags are filter buttons (`web/ui/activity/activity-pocket.tsx:460`) or field chips | Nowhere (`mob/ui/activity/SearchView.tsx:242`) | Hold or right click on a tag in Activité's search: *Renommer* | build: no command exists; a tag is only ever created (`cmd/transactions.ts:573`). PA-03 confirmed. A name already used merges the two | H | M |
| SY-30 | Delete a tag | Remove it from every operation | Nowhere | Nowhere | Same menu: *Supprimer*, *Étiquette supprimée*, *Annuler* | build: patterns.md:511 already specifies it. Check first how an older install reads a deleted tag record (`cmd/late-changes.ts:146`) | H | M |

## Premiers pas

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-31 | Go back, leave, resume, skip | Back, *Terminer plus tard*, *Passer* | Real link (`web/app/setup/steps/step-frame.tsx:141`), `finish-later.tsx:18` | Top bar and system back (`mob/ui/setup/SetupScreen.tsx:81-93`), close `:73` | Same | there | – | – |
| SY-32 | An account added by mistake | Delete it | No: `AccountForm` has no delete (`web/app/setup/steps/accounts-step.tsx:201`) | No (`mob/ui/setup/steps/AccountsStep.tsx:203`) | *Supprimer* in its sheet (setup.md:309) | build: today it follows the person into the app. `account.archive` exists; a true delete needs a new command. A loan's bill line must go too | H | M |
| SY-33 | A pot added by mistake | Delete it | No (`pots-step.tsx:115`) | No (`PotsStep.tsx:151`) | Same | build: `pot.archive` | H | S |
| SY-34 | A line added by mistake | Delete it | No: the editor gets no `menu` (`lines-step.tsx:98-131`) | No (`LinesStep.tsx:203-348`) | Same | build: `line.delete` exists and nothing is spent yet | H | S |
| SY-35 | A group added by mistake | Untick it | `groups-step.tsx:47` | `GroupsStep.tsx:60` | Same | there | – | – |
| SY-36 | A locked group box | Learn why | Disabled, no reason (`groups-step.tsx:49`) | *Utilisé par 2 lignes* (`GroupsStep.tsx:61-63`) | The same sentence (setup.md:151) | build: parity | M | S |
| SY-37 | Account row | Press the row, not the ✎ | Only ✎ (`accounts-step.tsx:105`) | Only ✎ (`AccountsStep.tsx:189`); pot and line rows do open (`PotsStep.tsx:114`, `LinesStep.tsx:158`) | The row opens the sheet | build: the same list behaves two ways | M | S |
| SY-38 | *Continuer* with no account or group | Learn what is missing | Disabled (`accounts-step.tsx:165`, `groups-step.tsx:130`) | Disabled (`AccountsStep.tsx:79`, `GroupsStep.tsx:50`) | Enabled; a press says what is missing | build: patterns.md:46. The button looks enabled at rest, so ask if the setup look is locked | M | S |
| SY-39 | Group edits, then Back or reload | Keep them, or be asked | Lost without a word: local state until *Continuer* (`groups-step.tsx:30-41`); no leave guard in setup | Same on back (`GroupsStep.tsx`) | Kept, or *Abandonner les modifications ?* | build | M | S |
| SY-40 | Last step's corrections, then Back | Keep them | Local draft (`begin-step.tsx:71`) | Local draft (`BeginStep.tsx`, `draft`) | Kept while in setup | build, with SY-39 | L | S |
| SY-41 | Progress segments | Press a done step | Decorative (`web/ui/plan/setup-progress.tsx:23`) | Decorative (`mob/ui/setup/SetupProgress.tsx`) | – | no: 6px bars, and *Retour* does it | – | – |
| SY-42 | Reorder accounts, groups, lines | Drag | None | None | – | no: order is changed later, in Plan and Comptes; setup stays short | – | – |

## Sign-in, the 12 words, pairing, restore

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-43 | Sign-in | Sign in, read why it failed | `web/app/connexion/sign-in-form.tsx:46-66` | `mob/ui/account/SignInScreen.tsx` | Same | there | – | – |
| SY-44 | Wrong Google account, asked for a code | Sign out | No way out on the code and words panels (`web/keys/unlock.tsx:92-106`); only the locked, revoked and data-home panels have it | None (`mob/keys/screens/PairScreen.tsx:101-148`) | *Se déconnecter* on both | build: the person is stuck in front of a full-screen gate. Adds one text button to that page | H | S |
| SY-45 | *J’ai mes 12 mots*, then change one's mind | Go back to the code | No Back, no link; only a reload (`unlock.tsx:60`, `:96`, `:100`) | Back (`WordsEntryScreen.tsx`, `onBack`) | A *Retour*; browser Back too | build | H | S |
| SY-46 | Paste the 12 words | Fill the 12 fields | All land in one field (`unlock.tsx:415-433`) | Same (`WordsEntryScreen.tsx:97-110`, `RestoreScreen.tsx:200-213`) | A paste of several words fills the fields from there on | build: words come in, nothing is copied out. recovery-phrase.md discourages notes on the phone, so add no hint about it | M | S |
| SY-47 | A field left blank | Learn which one | *«   » n’est pas dans la liste.* (`unlock.tsx:389-392`) | *Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre.* | The blank field in error, with its own words | build: bug B3 | M | S |
| SY-48 | A word from its first 4 letters | See it completed | Accepted, not completed (`packages/shared/src/keys/words.ts:18`) | Same | pairing.md:130 "a field completes its word" | build: complete on leaving the field | L | S |
| SY-49 | *Suivant* on the keyboard | Go to the next word | Tab | Keyboard closes: `next` with no `onSubmit` (`WordsEntryScreen.tsx:108`, `RestoreScreen.tsx:209`, `TextField.tsx:184-187`) | Focus the next field | build: bug B2 | H | S |
| SY-50 | A wrong word off screen | Be taken to it | No focus move (`unlock.tsx:370-373`) | No scroll (`WordsEntryScreen.tsx:60-63`) | Focus the first field in error | build: other forms do it | M | S |
| SY-51 | See, print, note the words | Print or save as PDF | `web/keys/phrase.tsx:119-175` | `mob/keys/screens/PhraseScreen.tsx:54-57` | Same | there | – | – |
| SY-52 | Copy the 12 words | A *Copier* button | None | None | – | rejected: recovery-phrase.md, no screenshot, no note on the phone | – | – |
| SY-53 | Check the words after noting | Type some back | Removed | Removed | – | rejected: owner, 15 December (recovery-phrase.md) | – | – |
| SY-54 | Expired code, offline, camera refused | Recover | *Nouveau code*, *Réessayer* (`unlock.tsx:322-337`) | `PairScreen.tsx:127-140`, `ScanScreen.tsx:21-59` | Same | there | – | – |
| SY-55 | Key missing after a phone transfer | Restore a backup | – | The code and *J’ai mes 12 mots* only (`PairScreen.tsx:103-116`, reached from `launch-hook.ts:132`) | *Restaurer une sauvegarde* too (backup.md:67) | build: with sync off, the backup is the only way back | H | S |
| SY-56 | Restore, words typed, then back | Not lose them | – | Leaves at once; back is held only while restoring (`RestoreScreen.tsx:154-155`) | *Abandonner les modifications ?*, as WordsEntry | build: parity inside one app | M | S |
| SY-57 | *Se déconnecter* on the locked and revoked pages | Leave no copy, know what is unsent | Signs out only: no count, no wipe (`unlock.tsx:112-117`) | Goes through the sign-out rules (`RevokedScreen.tsx:84`) | Design § 8.5: push or list the unsent changes, delete the copy | build: bug B4; `SignOutDialog` exists | H | S |
| SY-58 | Browser can't register | Know what failed | A lone *Réessayer* on an empty page (`web/keys/gate.tsx:214-221`) | – | The usual failure sentence above it | build | M | S |

## Sync off and on, unsent changes, error pages

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-59 | Sync status in the sidebar and the range line, failed or offline | Press it, retry | Sidebar: a `<p role="img">` (`web/ui/system/navigation-shell.tsx:283`), rail: an icon (`:398`). Range line: words inside the month button, which opens the months (`web/ui/bars/month-heading.tsx:67`) | Home's range line opens *Pas encore envoyées* with *Réessayer* (`mob/ui/sync/RelaySyncSheet.tsx:20-60`) | The sidebar item becomes a button opening the same list; `syncNow` exists (`web/local/react.tsx:302`) | build: the web shows the failure but has no retry anywhere. Same look at rest | H | M |
| SY-60 | Sync status below 600px | See it | The range line (`web/ui/bars/use-range-sync.ts:14`), the offline banner (`web/ui/pocket/offline-banner.tsx:21`) | Range line | Same | there; the press is SY-06 | – | – |
| SY-61 | One failed change | Retry or drop just that one | None | Count only, no rows (`mob/ui/sync/relay-status.ts:110-124`) | patterns.md:448 describes a note on the row | owner: dropping one record can break the ones that follow it. Retry all is enough; settle the docs | M | L |
| SY-62 | Turn sync off, on | Choose the phone, save a backup | `web/sync-mode/turn-off.tsx:56-330` | `mob/sync-mode/TurnOffScreen.tsx`, `SyncSwitchRow.tsx` | Same | there | – | – |
| SY-63 | Step 1 of turning off, offline or failed | Retry | The note sits inside the phone list, so a failed first read shows no message (`turn-off.tsx:113`, `:282-290`) | An empty list, *Continuer* off, no message (`TurnOffScreen.tsx:32-44`) | The failure and *Réessayer* | build: bug B5 | M | S |
| SY-64 | Data on another device; old copy | Export or delete what is unsent | `web/sync-mode/data-home.tsx` | `mob/sync-mode/ElsewhereScreen.tsx` | Same | there | – | – |
| SY-65 | 404 | Get out | *Aller au plan* (`web/app/not-found.tsx:12`) | Unknown links open Home (`mob/app/+native-intent.tsx:92`) | Same | there | – | – |
| SY-66 | Error page | Retry, or leave | *Réessayer* only (`web/ui/pocket/server-error.tsx:34`); inside the app the sidebar stays | *Réessayer* on the store's failure (`StoreFailed`) | – | no: outside the app there is nowhere better to send | – | – |

## Platform hooks, web

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-67 | Install Pocket from the browser | Add to the dock or desktop | No manifest, no theme colour (`web/app/layout.tsx:6-13`); icons exist | The APK | `app/manifest.ts`: name, icons, colours, `standalone` | build: small, no service worker needed (the E2EE design skips one, line 551). No ruling against it found | M | S |
| SY-68 | Shortcuts on the installed web app | Right click the icon | None | – | – | rejected: patterns.md § Quick-add shortcut, "The web has no equivalent" | – | – |
| SY-69 | Share to the web app | `share_target` | None | See SY-76 | – | no: needs an installed PWA on a phone, where the APK is the answer | – | – |
| SY-70 | Tab titles | Tell tabs apart | One per route, but every account, pot and loan page says *Comptes* (`web/app/(app)/accounts/[id]/page.tsx:4`, `pots`, `loans`), and five setup steps say *Premiers pas* (`setup/layout.tsx:10`) | – | The object's name, set in the browser: the server can't read it | build | L | S |
| SY-71 | Browser Back on an open dialog | Close it | Leaves the page: only Activité pushes history (`web/app/(app)/activity/activity-screen.tsx:104`) | Back closes sheets | – | same: WB-30. The hands-on pass saw 13 dialogs lose typed text on Back, against patterns.md:355. First verdict: no for small dialogs: Escape closes them, and forms in the shell are guarded. The screens' agents judge the large sheets | – | – |
| SY-72 | Real links, new tab | Ctrl-click | `/phrase`, `/setup/already`, `/confidentialite`, *Retour* are links | – | Same | there | – | – |
| SY-73 | Print | Print the kit | `phrase.tsx:162` | Android's print dialog | Same | there | – | – |

## Platform hooks, Android

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-74 | Hold the app icon | *Dépense* | – | One static shortcut (`apps/mobile/plugins/quick-add-shortcut.js:22-39`) | Same | there | – | – |
| SY-75 | More shortcuts, one per line | *Courses* | – | None | – | rejected: patterns.md:1095 "Only one shortcut in v1" | – | – |
| SY-76 | Share text or an amount to Pocket | From a bank SMS or a receipt mail | – | Pocket isn't in the share list (no SEND filter in `apps/mobile/app.json` or `app.config.ts`) | Add opens with the amount and the text as description; nothing is written | build, low: `pocket://ajouter` takes only a pot today (`mob/ui/add/deep-link.ts:26-43`), and the link rule stays: a link only opens a screen | M | M |
| SY-77 | Tap a reminder, cold start too | Land on the right screen | – | Add, Point, Clôture, or setup (`mob/notifications/links.ts:69-83`, `device.ts:241-253`) | Same | there | – | – |
| SY-78 | Android's own notification settings → Pocket | Open *Rappels* | – | No `NOTIFICATION_PREFERENCES` filter anywhere | settings.md:16 promises it | build, low: a small config plugin | L | S |
| SY-79 | Number on the app icon | See what waits | – | Off (`device.ts:53-58`) | – | no: no guilt; set on purpose | – | – |
| SY-80 | Predictive back | See what is behind | – | On (`apps/mobile/app.json:16`) | – | native; the feel per screen was not checked | – | – |
| SY-81 | Turn the phone | Landscape | Fluid layout | Portrait (`app.json:6`) | – | no: portrait is set on purpose | – | – |

## Forms, both apps

| ID | Element | What a person tries | Web today | Android today | Expected | Verdict and reason | Value | Size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SY-82 | *Suivant* between fields | Next field | Tab | Every field says *Terminé* and closes the keyboard (`TextField.tsx:99`, `:185`); no form chains its fields | *Suivant* moves on; the last says *Terminé* (patterns.md:66) | build: one change in the kit serves every form | H | M |
| SY-83 | Enter / *Terminé* saves | Save | Enter submits, except SY-20 | *Terminé* only closes the keyboard | – | rejected on Android: patterns.md:66, "does not submit" | – | – |
| SY-84 | Press an amount that is filled | Replace it by typing | Selected in the big entry (`web/ui/objects/amount-entry.tsx:57`), not in `MoneyField` (`web/ui/system/money-field.tsx:70`) | Selected in `EntryAmountField.tsx:89`, not in `AmountField.tsx:86` | Selected everywhere | build: the same field behaves two ways | H | S |
| SY-85 | First field when a sheet opens | Type at once | Set for a new pot and line (`web/ui/accounts/dialogs.tsx:682`, `lines-step.tsx:121`); elsewhere the browser's dialog picks its first control | Only Add and search | Focus the first empty field of a *new* object | build on Android for new objects only: an edit sheet must not open the keyboard | M | S |
| SY-86 | Clear a field | A cross | Search only | Search only (`SearchField.tsx:49-53`) | – | no: SY-84 makes replacing one gesture | – | – |
| SY-87 | Autofill | Saved words, names | `off` on amounts and words | Default | – | native | – | – |
| SY-88 | A failed save | Know why, retry | `FormError` with *Réessayer* | Same (`mob/ui/system/FormError.tsx`) | Same | there | – | – |
| SY-89 | App-wide keyboard shortcuts | *N* to add | None | – | – | rejected: 03-features:194, Never | – | – |

Settled rulings met here and not proposed again: home-screen widget, actions inside notifications, hide amounts, edit many (all in the brief).

## Top gaps

1. **Undo a mistake in setup** (SY-32, 33, 34). Web: `web/app/setup/steps/{accounts,pots,lines}-step.tsx`, `setup-writes.ts`, `web/ui/accounts/dialogs.tsx`. Android: `mob/ui/setup/steps/{Accounts,Pots,Lines}Step.tsx`, `writes.ts`. Commands: `line.delete`, `pot.archive`, `account.archive` exist; `account.delete` would be new. Resting look: none, it lives in the sheets.
2. **A way out of the unlock pages** (SY-44, 45, 57). Web: `web/keys/unlock.tsx`, reusing `SignOutDialog` from `web/ui/settings/account-section.tsx`. Android: `mob/keys/screens/PairScreen.tsx`. No command (server call). Resting look: one text button on the code and words pages.
3. **Rename and delete a tag** (SY-29, 30). `packages/shared/src/commands/transactions.ts` or a new `tags.ts`; web `web/ui/activity/activity-pocket.tsx`; Android `mob/ui/activity/SearchView.tsx`. New commands `tag.rename`, `tag.delete`. Resting look: none (hold, right click). Check older installs first.
4. **See and retry unsent changes** (SY-59, 06). Web: `web/ui/system/navigation-shell.tsx`, `web/keys/sync-section.tsx`, a new small dialog. Android: `mob/sync-mode/SyncSwitchRow.tsx`, reusing `RelaySyncSheet`. No command. Resting look: none.
5. **The keyboard's *Suivant*** (SY-49, 82). Android only: `mob/ui/system/TextField.tsx`, `AmountField.tsx`, `FormSheet.tsx`, then the two 12-word screens. Resting look: none.
6. **Select a filled amount on focus** (SY-84). `web/ui/system/money-field.tsx`, `mob/ui/system/AmountField.tsx`. Resting look: none.
7. **The new device shows in *Appareils*** (SY-25, 26). Android: `mob/keys/screens/DevicesScreen.tsx`, `mob/keys/index.tsx` (`useFocusEffect`). Resting look: none.
8. ***Restaurer une sauvegarde* when the key is missing** (SY-55). Android: `PairScreen.tsx`. Resting look: one text button on that page only.
9. **The 12 words: paste, blank field, first error, leave guard** (SY-46, 47, 50, 56). A shared helper in `packages/shared/src/keys/words.ts`, then `unlock.tsx`, `WordsEntryScreen.tsx`, `RestoreScreen.tsx`. Resting look: none.
10. **Small parity set** (SY-09, 10, 20, 36, 37, 38). One file each. SY-09 adds a footer line; SY-10 and SY-36 add a line only in that state; SY-38 changes the button at rest.

## Bugs found on the way

- **B1, Android.** `mob/keys/screens/DevicesScreen.tsx:57` loads on mount only. *Appareils* → *Ajouter un appareil* → scan → *Ajouter*: back on the list, the new device is missing until the screen is opened again. `note` (`:52`) is also never cleared, so *Disponible en ligne* stays after a later success.
- **B2, Android.** `WordsEntryScreen.tsx:108` and `RestoreScreen.tsx:209` ask for *Suivant*, but `TextField.tsx:185` always blurs. Type word 1, press *Suivant*: the keyboard closes.
- **B3, both.** `wordEntryErrors` (`packages/shared/src/keys/words.ts:36-39`) accepts a blank field. Leave word 5 blank and submit. Web: *«   » n’est pas dans la liste.* Android: *Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre.*, which blames the order.
- **B4, web.** `web/keys/unlock.tsx:112-117`: *Se déconnecter* on the locked, revoked and data-home notes calls `authLogout` only. The browser's copy stays, and unsent changes are neither pushed nor listed (design § 8.5). To reproduce: untick *Se souvenir*, reload, *Se déconnecter*, look at IndexedDB.
- **B5, both.** Step 1 of turning sync off says nothing when the phones can't be read. Android swallows the failure (`mob/sync-mode/TurnOffScreen.tsx:32-44`); web sets a note but only draws it once the phones are there (`web/sync-mode/turn-off.tsx:282-290`). Make `GET me` fail as step 1 opens: an empty step, *Continuer* disabled, no message, no *Réessayer*.
- **B6, both.** `syncStatusMeta` (`packages/shared/src/keys/copy.ts:207-220`) says *à jour* when the sync failed with nothing to send (a failed pull). Réglages says up to date while the web sidebar says *en échec*.
- **Docs drift.** settings.md: *Repartir de zéro* and *Paramètres supplémentaires dans l’application* aren't built.

## Not checked

- Anything that needs a device: predictive back per screen, state after Android kills the app, a hardware keyboard, whether a reminder tapped while Add is open stacks a second Add (`useNotificationsBootstrap.ts:62` uses `push`).
- Anything that needs a browser: the six bugs come from reading, not from a run.
- Whether a revoked browser still holds its key when B4 happens, so whether the copy left behind can be read.
- How installs already in the field read a deleted or renamed tag.
- `mob/sync-mode/UploadScreen.tsx` was not read in full.
