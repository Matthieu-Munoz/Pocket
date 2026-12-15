# Owner round 4: starting mid-month, scrolling, the QR code, the app lock

The owner's feedback on 1.0.0 (build 1895), 15 December 2026. The owner approved the design in §1 to §5 that day (_Approved everything, proceed fully_). What is marked **(call)** was settled while writing it up: the owner hasn't seen it, so the plan's kick-off report lists it.

In the owner's words:

- the QR code scanned from Google Lens opens a "page not found" and the sync fails; the in-app scan works;
- turning the fingerprint on should ask for the fingerprint;
- scrolling triggers other things, "awful to use";
- onboarding during a month is messy: "what's currently on my account should be what's left for the month, and the rest of the plan should apply on that"; nothing from before the account's creation is applied again;
- "fix any other bugs and missing todos too".

**Goal.** Whatever the day someone arrives, setup is short, asks for nothing they must reconstruct, and _Reste à dépenser_ is right that evening.

**Anti-goals.** Asking what was already spent. A first month that applies a payment already inside the balance. A scroll that changes data. A link that hands over the key without a confirmation. Any change to a month that has no start record (§1.6).

## 1. Starting from today's balances

### 1.1 The rule

The **first month** runs from the **start**: the moment setup finishes (its Paris day is the _start day_).

> Reste à dépenser (first month) = opening + income still to come + other income since the start − bills and savings still to come − spent since the start

- **Opening** = the sum, at the start, of the balances of the _current_, _cash_ and _mealVoucher_ accounts. Savings accounts, pots and loans never count. It can be negative.
- **Still to come** = the first month's dated lines kept ticked in the last step (§1.3), at planned or actual amount as in any month. Pot-paid bills keep their rule.
- A dated line whose due day is before the start day is **ignored in the first month**: not planned, not _à valider_, not proposed as a transfer, never logged automatically, not counted by the close, the check-in, the reminders or the coming months. This holds for a line added after setup too.
- A row **dated before the start day**, typed later, changes neither _Reste à dépenser_ nor a balance: the balance given at the start already holds it. Add and the edit form say so in one sentence. **(call)**
- From the second month on, nothing changes. The first month's leftover goes through the usual close.

Worked example, the one the owner saw: start 15 December, month 5 December → 4 January. Salaire 2 400 € (the 5th), Loyer 780 € (the 5th), Téléphone 16 € (the 20th), Épargne 100 € (the 28th), 1 200 € on the current account. Reste à dépenser = 1 200 − 16 − 100 = **1 084 €**. Salaire and Loyer are ignored.

### 1.2 Everyday lines

In the first month a spending line plans the share of the month that is left, today included, as `daysLeft` counts: `planned × days left ÷ days of the month`, rounded to the euro. 300 € on 15 December: 21 of 31 days, **203 €**. (The chat said 20 days and 194 €; that miscounted today. The rule is what was approved.)

- A weekly line counts its occurrences from the start day on.
- An amount changed by hand for that month is taken as typed, never shared out. **(call)**
- _Reste à dépenser_ doesn't depend on this; line progress, _Plan_ and the rollover do.

### 1.3 The last step of setup

It replaces step 6, _Ce qui s'est déjà passé ce mois-ci_, and its total of past spending. It shows **every day of the month, the first included**, so progress always says six steps.

```
Ce qui reste à venir ce mois-ci
Décoche ce qui est déjà passé sur ton compte.

Sur tes comptes aujourd'hui            1 200 €
  Compte courant                       1 150 €
  Espèces                                 50 €

[✓] Téléphone, le 20                    − 16 €  ✎
[✓] Épargne, le 28                     − 100 €  ✎
────────────────────────────────────────────
Reste à dépenser aujourd'hui           1 084 €
                                  [ Commencer ]
```

- Lists the dated lines due from today to the end of the month. Due after today: ticked. **Due today: unticked**, with _Coche-le s'il n'est pas encore passé_.
- Unticked = already in the balance: ignored in the first month like an earlier line.
- `✎` changes the amount for this month only.
- _Sur tes comptes_ can be tapped to correct a balance without going back.
- The pinned figure is exactly what Home shows next.
- Nothing left to come: the step shows the balances and _Commencer_.
- **Paid early (call):** in the month's last five days, income due in the first five days of the next month is listed under _Déjà reçu pour janvier ?_, unticked. Ticked, its amount leaves the opening and counts as January's, moving no balance (the existing `beforePocket` row does this). Without it, someone joining on 3 January with the salary of the 5th already paid would have it twice.

The rest of setup stays. Two fixes in it: step 5's margin describes a full ordinary month (a first month's share would look wrong against a monthly plan), and steps 2 and 5 say in their help that nothing before today is needed. Final French strings go to `docs/design/09-content.md` first.

### 1.4 The screens of the first month

- **Home**: the hero and its breakdown start with _Sur tes comptes au 15 décembre_, where a usual month has its income. No ignored line appears.
- **Plan**, first month: the same opening row; an ignored line stays in its group, pencil, _avant Pocket_, counted nowhere.
- **Close, reports, check-in, coming months, export**: the same figures from the same functions. The first month is named as partial (_depuis le 15 décembre_).

### 1.5 The owner's account, and any other already in its first month

The owner's account was set up on 15 December at 17:43, in the old way. Once, on Home, in the first month only, for a setup finished before this version: _Repartir de tes soldes d'aujourd'hui ?_ It opens §1.3's step on the current balances, each editable. Confirming:

- sets the start to now; plan, accounts, pots and settings are kept;
- keeps every entry in Activité with its effect on balances, but entries created before the new start stop counting in the month;
- can be undone from the snackbar.

_Plus tard_ closes it; it stays reachable from Réglages until the month ends **(call)**. On several devices, one restart wins and the offer goes everywhere.

### 1.6 Storage and compatibility

Left to the builder, within these constraints:

- The start (moment, opening, per-line choices) is **stored**, never worked out again from balances that move.
- A month with no start record gives exactly today's figures. **No golden figure in an existing test changes.**
- One implementation in `packages/shared`; no calendar or opening logic in an app.
- An older app must not misread or erase the new data: use the record version rule (`local/records.ts`), both apps ship together.
- Closed months never change. Accounts with their own month (round 3) follow their own calendar.
- Export and restore carry the start.

## 2. Scrolling

**Cause, reproduced on the emulator.** Activité's rows and Comptes' pending transfers use `ReanimatedSwipeable` (`ui/activity/SwipeRow.tsx`). It takes the touch after 10 dp sideways with no limit on vertical movement, and on release adds the finger's speed to the distance. A drag 300 px across and 600 px up opened the delete panel instead of scrolling; a 45° swipe in 120 ms **deleted an expense**.

**Wanted.** A row moves only for a clearly sideways gesture. It acts only when the finger **is** past 40 % of the row's width at release; speed never counts; coming back cancels. A vertical or diagonal scroll always scrolls. TalkBack's action and _Annuler_ stay. The component has no setting for either limit, so the gesture is ours.

Then the rest of the app, same standard: nothing acts, opens, buzzes or looks pressed because a scroll began on it (`PressBase` plays its press and haptic at first touch), no long press fires once the finger has moved, a tap that stops a moving list opens nothing. Checked already, fine: Plan and Activité for the last two.

**Proof:** an emulator script of gestures (vertical, 30°, 45°, 60°, short flick, rest then scroll, tap on a moving list) on the four tabs, setup and a long sheet. Nothing changes in the store.

## 3. The pairing code from any scanner

**Cause.** The code is the text `pocket:pair:v1:…`. Android gives it to Pocket, whose link allowlist (`app/+native-intent.tsx`) sends every unknown link to Home: the code is dropped in silence. Reproduced warm and cold. The owner's "page not found" was **not** reproduced, so the owner's own Lens scan is part of the gate.

**Wanted.**

- The code becomes a web address on the server that made it, its parts after `#` so they never reach a server or its logs.
- With Pocket installed, it opens the app (verified Android App Link: intent filter and `/.well-known/assetlinks.json` with the release certificate). Otherwise a public page says what the code is for, with a button that opens Pocket. That page sends nothing, isn't indexed, and drops the `#` part from the address once read.
- In Pocket: the existing confirmation, naming the device. **Nothing is sent before the tap.** A link can come from anyone, so the sentence says to accept only a device in front of you, and with the app lock on the fingerprint is asked first.
- The in-app scanner reads the new code and the old one. Old-style links open the same confirmation.
- Each has its own sentence: locked, signed out, setup not done, this phone has no key yet, code expired or already used, offline, the phone's own code.
- The code's parts stay out of logs, route parameters and the navigation state.
- `native-intent.test.ts` keeps its rule: every other link goes Home, no link writes without a tap.

Build 1895 can't read the new code: at release, the phone updates first.

## 4. The app lock

`appLock.setEnabled` saves without asking. Now both directions ask for the fingerprint or the phone's code first, with their own prompt title. Only a success changes the switch; a cancel or failure leaves it as it was, with no error. No screen lock on the phone any more: turning off works, turning on stays impossible as today. The prompt's own trip to the background locks nothing.

## 5. Other bugs and leftovers

1. Expenses moved with _Compte pour_ count in their line's total but are missing from the list the line opens, from Home and from the close, on both apps. The list uses the month they count for, as _Hors plan_ does.
2. `scripts/stress`: `NEVER_TAP` needs _C'est fait_.
3. `views/testing.ts`: its TODO waits for code that has landed.
4. Every row of Phase 7's findings ledger and every _Follow-ups_ list since local-first is checked against the code. What is still a defect is fixed; what is done is marked; the roadmap's backlog loses what exists (group reordering on Android does).
5. Defects met while building are fixed in the round if small, listed for the owner otherwise.

**Out:** the backlog's features (passkeys, per-field merging, rotation without pairing again, the week's first day, inline editing), and error tracking.

## 6. Approaches considered

- **First month from the balances (chosen)**, or keep the whole month's plan and ask better questions: still asks people to rebuild what they spent. Or start at the next month: simple, but nothing useful for up to a month.
- **The code as a web address (chosen)**, or only letting the app accept today's text: smaller, but a scanner that searches the text, or a phone without Pocket, still fails, and the "page not found" isn't explained.
- **Our own swipe (chosen)**, or a larger side offset on the library's: it keeps the speed rule, which is what deletes.

## 7. Done when

- The worked example and a setup on the first day, the 15th, the last day and the last five days give the expected figures, equal on both apps, to the cent.
- The gesture script changes nothing.
- A code read outside the app pairs a browser, cold and warm, on the emulator; then on the owner's phone with Lens.
- Full local `pnpm verify --docker` in a clean worktree, screenshots shown to the owner.
- Shipping waits for the owner's word.
