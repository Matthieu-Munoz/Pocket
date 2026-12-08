# Login (Connexion)

**Answers:** is this me?

Pocket has one user and runs on the public internet, so it needs a login (spec: _Login, In v1_). The screen is as small as a login can be: the wordmark, one password field, one button. The login method itself is the builder's call ([Left to the builder](../../spec/04-v1-scope.md#left-to-the-builder)): a password with a session on web, a long-lived token on Android. Pattern: [Authentication](../patterns.md#authentication).

Routes: Android `/login`, web `/login` (redirects to the requested page after success, `?next=/plan`).

## Entry points

- First launch on Android, or first visit on web.
- Session expired or token revoked: any screen redirects here with _Ta session a expiré. Reconnecte-toi._
- _Se déconnecter_ in [Settings](settings.md).

On Android, the token is long-lived: the owner should see this screen once per install, and again only after logging out.

## Android layout

```
┌──────────────────────────────────────────┐
│                                          │
│                                          │
│                                          │
│                 ⌓                        │ pocket glyph, `primary`, 48dp
│               pocket                     │ wordmark, lowercase, `onSurface`
│                                          │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │ Mot de passe                       │  │ filled text field, label
│  │ ••••••••••••                    ◉ │  │ inside; show/hide trailing
│  └────────────────────────────────────┘  │ icon
│                                          │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │            Se connecter            │  │ filled button, full width
│  └────────────────────────────────────┘  │
│                                          │
│                                          │
└──────────────────────────────────────────┘
```

- No top app bar, no navigation. The content is vertically centered in the space above the keyboard; when the keyboard opens, the field and the button stay visible (IME inset).
- No username field: there is one user. If the builder's method needs a username, it goes above the password with the label _Identifiant_.
- No _Mot de passe oublié_ link: the owner resets it on the server with a one-line command that M1 adds and documents (see [Decisions](README.md#decisions)).
- No server address field: the server URL is part of the build.
- The field supports Android autofill (password managers) with the `password` autofill hint.

## Web layout

A centered column, 360px wide, on the `surface` page; no sidebar. Same content: glyph, wordmark, field, button. The page title (browser tab) is _Connexion – Pocket_.

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│                           ⌓                                  │
│                         pocket                               │
│                                                              │
│                ┌──────────────────────────────┐              │
│                │ Mot de passe              ◉ │              │ filled field, as on Android
│                └──────────────────────────────┘              │
│                ┌──────────────────────────────┐              │
│                │         Se connecter          │              │
│                └──────────────────────────────┘              │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

The field is the same filled text field as on Android (Pocket uses filled fields everywhere; [Text fields](../components/system-components.md#text-fields)). It uses `autocomplete="current-password"` so browsers and password managers fill it. Same layout at every window class.

Web only: below the button, a plain text link _Télécharger l’app Android_ (`body-medium`, `onSurfaceVariant`, underlined) downloads the APK from the public `/pocket.apk`. The login page is where a phone's browser lands first, so the owner can install the app without logging in on the web.

## Content hierarchy

The wordmark tells you where you are; the field is the only thing to do. The button is the only `primary` element besides the glyph.

## Components

[Text fields](../components/system-components.md#text-fields) (password, with the visibility toggle as an [icon button](../components/system-components.md#icon-buttons)), [Buttons](../components/system-components.md#buttons) (filled), [Progress and loading](../components/system-components.md#progress-and-loading). Wordmark and glyph per [07-iconography.md](../07-iconography.md#wordmark).

## States

| State                                                  | What shows                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Empty**                                              | Button enabled; pressing it with an empty field shows _Indique ton mot de passe_ under the field.                                           |
| **Submitting**                                         | Button shows a small `LoadingIndicator` in place of its label, stays the same width, disabled. Field read-only.                             |
| **Wrong password**                                     | Field in error state, _Mot de passe incorrect_ under it; the field keeps its value, selected, so retyping replaces it. `REJECT` haptic.     |
| **Too many attempts** (if the server rate-limits)      | _Trop d’essais. Réessaie dans 5 minutes._ under the field; button disabled until then.                                                      |
| **Server unreachable**                                 | _Le serveur ne répond pas. Réessaie dans un moment._ under the button; button label _Réessayer_.                                            |
| **Offline (Android)**                                  | _Pas de connexion. Connecte-toi une fois en ligne._ under the button. A logged-in app never shows this screen offline: the token is stored. |
| **Session expired**                                    | Arriving from a redirect: a one-line note above the field _Ta session a expiré. Reconnecte-toi._                                            |
| **Unsent operations** (Android, after a forced logout) | Kept on the phone and sent after the next login; a note above the field: _2 opérations attendent d’être envoyées._                          |
| **Success**                                            | Android: Home (or Setup if nothing is set up). Web: `next` or `/`. No success message.                                                      |

## Interactions

| Target                               | Gesture | Result                                                                                    |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------------- |
| Field                                | Type    | Clears the error state on the first keystroke.                                            |
| Visibility icon                      | Tap     | Shows / hides the password. Label _Afficher le mot de passe_ / _Masquer le mot de passe_. |
| _Se connecter_                       | Tap     | Submits.                                                                                  |
| Keyboard action (Android IME _Done_) | Tap     | Submits.                                                                                  |
| Back (Android)                       | Gesture | Leaves the app (nothing behind this screen).                                              |

**Web keyboard:** focus starts in the field; `Enter` submits.

## Motion

None beyond the button's press shape morph and the loading indicator. Success uses the default screen transition (fade through on Android, a view-transition cross-fade on web; [Transitions](../06-motion-haptics.md#transitions-between-screens)).

## Accessibility

- The page has one heading, _Connexion à Pocket_ (visually hidden; the wordmark is decorative and has the text alternative _Pocket_).
- Errors are announced as assertive live regions and linked with `aria-describedby`.
- The visibility toggle is a 48dp target.
- No time limit on typing.

## Copy

From [09-content.md](../09-content.md): _Mot de passe incorrect_, _Ta session a expiré. Reconnecte-toi._, _Le serveur ne répond pas. Réessaie dans un moment._, _Réessayer_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Connexion_, _Connexion à Pocket_, _Mot de passe_, _Se connecter_, _Identifiant_ (only if needed), _Indique ton mot de passe_, _Trop d’essais. Réessaie dans 5 minutes._, _Pas de connexion. Connecte-toi une fois en ligne._, _2 opérations attendent d’être envoyées._, _Afficher le mot de passe_, _Masquer le mot de passe_.
