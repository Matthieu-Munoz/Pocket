# Sign-in and first run (Connexion)

[Motion decisions](../motion/coverage.md#interaction-sign-in.splash.launch-pocket-normally) · [Play the reference](../motion-library.html#interaction-sign-in.splash.launch-pocket-normally) · `pnpm motion:find sign-in`

**Answers:** who am I, and where does my budget live?

One door for both apps: Google sign-in ([accounts design § Signing in](../../superpowers/specs/2026-12-08-google-accounts-design.md#signing-in)), with the rules local-first changes ([design § 8.5](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#85-signing-out-switching-users-deleting-the-account)): a session is needed to sync and for account actions, not to use the budget. After the first sign-in of a new Pocket, Android asks once where the budget lives; the owner's upgrade from the Phase 6 app runs the migration instead. Replaces [login.md](login.md) (the password login retired on 8 December 2026).

Design pass board: [Sign-in and first run](local-first/canvas/SignIn.dc.html). Lanes: web-auth, mobile-auth, keys-ux (first run), legacy-bridge (the migration's logic).

Routes: web `/connexion` (public, with `?next=<path>` and `?expired=1`) and `/confidentialite` (public); Android `/sign-in`. First run, Android only: `/first-run` (where the budget lives) and `/first-run/migrate` (the owner's migration); these two are proposed here, and the lane that builds them updates this line if it names them otherwise.

## Entry points

- Web: any page without a live session goes to `/connexion?next=<path>`; a sign-out lands here. `next` names a screen with its month, its week and how its list is read, nothing else. The record or the search that was open waits in the browser, and comes back only if the same account signs in.
- Android: launch without a session token; a sign-out lands here.
- _Se reconnecter_ on Home's session-expired slip ([home.md](home.md#what-waits)), with sync on.

Where sign-in leads:

| Case                                                  | Next                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New Pocket, Android                                   | [First run](#first-run-where-the-budget-lives), then [the tour](setup.md#the-tour) and _Premiers pas_. With sync on, the 12 words are made at once and shown on one screen, _C’est noté_ or _Plus tard_, before the tour; after _Plus tard_ they wait on Home's banner. They never block setup |
| New Pocket, web                                       | [The tour](setup.md#the-tour), then _Premiers pas_. No choice: the web is always synced                                                                                                                                                                                                        |
| Known device with its key                             | Back to `next` (web) or Home                                                                                                                                                                                                                                                                   |
| Existing Pocket, sync on, a device without the key    | _Ajoute cet appareil à ton Pocket_ ([pairing.md](pairing.md))                                                                                                                                                                                                                                  |
| Existing Pocket, sync off, the data home is elsewhere | _Tes données sont sur un autre appareil_ ([sync.md](sync.md#the-data-home-screen))                                                                                                                                                                                                             |
| The owner's upgrade (Phase 6 APK replaced)            | [The owner's migration](#the-owners-migration), _Continuer_, then the 12 words, _C’est noté_ or _Plus tard_ ([recovery-phrase.md](recovery-phrase.md))                                                                                                                                         |

## Web layout

```
┌──────────────────────────────────────────────────────────────────────┐
│                         (brand surface, whole window)                │
│              ╭──────────────────────────────────────╮                │
│              │            ⌓ pocket                  │ mark + wordmark, primary
│              │       Ton budget personnel           │ bodyLarge, pencil
│              │                                      │
│              │  ⓘ Pocket n’accepte pas encore de    │ the note slot (errors only)
│              │    nouveaux comptes.                 │
│              │  [ G  Continuer avec Google        ] │ Google's button, full width
│              │            Confidentialité           │ text button
│              ╰──────────────────────────────────────╯                │
└──────────────────────────────────────────────────────────────────────┘
```

- The page is the brand surface (`pocket.brand`); a 400px card on `pocket.object`, `corner.extraLarge`, 48px top padding, centred text.
- The mark and the wordmark in `primary`, as on the splash ([07-iconography](../07-iconography.md)); under them _Ton budget personnel_.
- _Continuer avec Google_ is Google's own button (white, outlined, the G), built from Google's official asset and branding rules in both themes; the boards draw the G in Pocket's colours only as a stand-in. Android draws the G's four colours from the `google` token group (`docs/design/tokens.json` › `color.google`, one value for every scheme: Google's mark, never themed); the web uses Google's own rendered button.
- _Confidentialité_ links to `/confidentialite`.
- Errors take one slot above the button: a neutral outlined note with `info`, never red.

## Android layout

The same card content on a full-screen brand surface, without the card: mark and wordmark, _Ton budget personnel_, the note slot, the Google button (full width, 16dp margins), _Confidentialité_. Dark theme: the brand surface's dark value, the button stays Google's light one.

## First run: where the budget lives

Android only, once, after the first sign-in of a new Pocket and before [the tour](setup.md#the-tour) ([design decision 7](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#63-the-first-device)).

```
┌──────────────────────────────────────────┐
│  Où garder ton budget ?                  │ headlineSmall
│                                          │
│  ╭──────────────────────────────────────╮│ choice card, chosen:
│  │ (●) Sur tes appareils, synchronisé   ││ 2dp primary outline
│  │     [Recommandé]                     ││ badge, secondary container
│  │     Chiffré sur ce téléphone avant   ││
│  │     d’être envoyé : le serveur ne    ││
│  │     peut pas le lire. Tu le retrouves││
│  │     sur ton ordinateur et sur un     ││
│  │     nouveau téléphone.               ││
│  ╰──────────────────────────────────────╯│
│  ╭──────────────────────────────────────╮│ choice card, 1.5dp hairline
│  │ ( ) Garder sur ce téléphone          ││
│  │     Rien ne part sur le serveur. Sans││
│  │     sauvegarde, perdre ce téléphone, ││
│  │     c’est perdre ton budget.         ││
│  ╰──────────────────────────────────────╯│
│                                          │
│  Tu pourras changer dans Réglages ›      │ bodySmall, pencil
│  Synchronisation.                        │
│  [             Continuer              ]  │ primary
└──────────────────────────────────────────┘
```

- Each card is the whole radio target ([Radio button](../components/pocket-controls.md#radio-button)); the chosen one takes a 2dp `primary` outline on `surfaceContainerLow`. The badge _Recommandé_ is a quiet `secondaryContainer` chip, not the highlighter.
- Sync is preselected. _Continuer_ with sync on makes the data key and the 12 words and uploads the envelope; with _Garder sur ce téléphone_ it makes the key only (the 12 words come with the first backup or when sync is turned on, [backup.md](backup.md)).

## The owner's migration

The first launch of the local-first APK over the Phase 6 one, signed in as the owner ([design § 11](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#11-migration-of-production-backups-and-rollback)). No choice screen: sync is on.

```
┌──────────────────────────────────────────┐
│                 `lock`                   │ 48dp, primary
│       Pocket passe en mode chiffré       │ headlineSmall
│                                          │
│  ✓ Envoi des opérations en attente       │ check_circle, filled, primary
│  ✓ Copie de ton budget sur ce téléphone  │
│    Vérification des chiffres             │ to do: pencil
│  ━━━━━━━━━━━━━━━━━━━━━━━━━──────────     │ determinate linear progress
└──────────────────────────────────────────┘
```

| State            | What shows                                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **In progress**  | The steps tick one by one; the bar under them is determinate. Nothing to tap.                                                                                                                                                                                     |
| **Check passed** | All three ticked; a note with `verified`: _Tout est là : 507,85 € à dépenser jusqu’au 4 janvier, comme avant._ (the hero figure before and after, to the cent); _Continuer_ → the 12 words, _C’est noté_ or _Plus tard_, then Home.                               |
| **Check failed** | The third step shows `info` instead of a tick; an outlined neutral note with `info`: _Les chiffres ne correspondent pas. Rien n’a été changé : Pocket fonctionne comme avant._; _Réessayer_ starts again from step one. No red. The Phase 6 data stays as it was. |

## States

| State                                 | What shows                                                                                                                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default**                           | Wordmark, line, Google's button, _Confidentialité_.                                                                                                                                                                                                        |
| **Signing in**                        | The button shows Google's own flow (a redirect on the web, Credential Manager's sheet on Android); on return the button is disabled until the session is set.                                                                                              |
| **Cancelled**                         | Note _Connexion annulée._ Android: the person closed Google's sheet. The web: the server refused Google's token; closing Google's popup calls nothing in Google Identity Services' popup mode, so the card shows no note and the button stays ready.       |
| **Google down**                       | Note _Google ne répond pas. Réessaie dans un instant._                                                                                                                                                                                                     |
| **No Google account** (Android)       | Note _Aucun compte Google sur ce téléphone. Ajoute-en un dans les réglages d’Android, puis réessaie._ (proposed, [09-content § Sign-in](../09-content.md#sign-in)), when Credential Manager answers that the phone has none (`ERR_NO_CREDENTIAL`).         |
| **Sign-up closed** (allowlist)        | Note _Pocket n’accepte pas encore de nouveaux comptes._ The allowlist refuses everyone but the owner (`POCKET_SIGNUP_ALLOWLIST`).                                                                                                                          |
| **Account closed**                    | Note _Ce compte est suspendu ou en cours de suppression._ The owner suspended it in the admin console, or its 30 days are over and the purge hasn't run yet.                                                                                               |
| **Session expired, sync on**          | Note _Ta session a expiré. Reconnecte-toi pour envoyer tes modifications._ Signing back in as the same account sends the outbox. Until then the app keeps working on its local data; Home shows the slip _Reconnecte-toi_ ([home.md](home.md#what-waits)). |
| **Deletion cancelled**                | Signing back in within 30 days of _Supprimer mon compte_ cancels it: snackbar _Ta demande de suppression est annulée._ on the next screen.                                                                                                                 |
| **Dev sign-in** (never in production) | With `POCKET_DEV_SIGN_IN`, an email field above the button for test accounts (accounts design § Dev and test sign-in). Not Pocket copy.                                                                                                                    |

One Google account per installed app: signing in with another account on a phone that still holds a budget isn't offered in this phase; the current data is removed first, by signing out ([settings.md](settings.md#compte-google)).

## Interactions

| Target                    | Gesture | Result                                                        |
| ------------------------- | ------- | ------------------------------------------------------------- |
| _Continuer avec Google_   | Tap     | Google sign-in; then the next screen from the table above.    |
| _Confidentialité_         | Tap     | `/confidentialite` (web; Android opens it in the browser).    |
| A choice card (first run) | Tap     | Selects it.                                                   |
| _Continuer_ (first run)   | Tap     | Makes the key (and the 12 words with sync on), then the tour. |
| _Réessayer_ (migration)   | Tap     | Runs the three steps again from the first.                    |
| _Continuer_ (migration)   | Tap     | The 12 words.                                                 |

## Accessibility

- Web: the wordmark is the page's h1 (_Pocket_); the note is a polite live region read when it appears. Android: the note is announced when it appears.
- The Google button keeps Google's accessible name, _Continuer avec Google_.
- First run: the cards form one radio group labelled by the title _Où garder ton budget ?_; each card reads its title, the badge, then its supporting text.
- Migration: the steps are a list; each step's done state is exposed (a ticked step is announced as done, the current one as in progress), and the bar is a determinate progress with its value. The check's result is announced once.
- Touch targets 48dp; text scales to 200 % with the card growing, never truncating.

## Copy

From [09-content.md](../09-content.md): [Sign-in](../09-content.md#sign-in) and Setup's _First run_ and _The owner's migration_ tables ([Setup](../09-content.md#setup)).
