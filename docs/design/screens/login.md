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
│██████████████████████████████████████████│ top half: the brand surface
│██████████████████████████████████████████│ (`pocket.brand`), edge to edge,
│█████████████████ ⌓ ██████████████████████│ pocket mark, white with its
│███████████████ pocket ███████████████████│ yellow bar, 48dp; wordmark white
│██████████████████████████████████████████│ (`pocket.onBrand`)
│                                          │
│  Mot de passe                            │ label above (`labelLarge` 500)
│  ╭────────────────────────────────────╮  │ Pocket text field, 52dp,
│  │ ••••••••••••                    ◉ │  │ show/hide trailing icon
│  ╰────────────────────────────────────╯  │
│                                          │
│  ╭────────────────────────────────────╮  │
│  │            Se connecter            │  │ primary button, full width,
│  ╰────────────────────────────────────╯  │ on its base
│                                          │
└──────────────────────────────────────────┘
```

- No top app bar, no navigation. The top half is the screen's one brand surface ([../02-color.md](../02-color.md#brand-surfaces)): _Encre_ (`pocket.brand`) behind the status bar, with the mark and the wordmark in white (D32, [Wordmark](../07-iconography.md#wordmark)). The form sits below it on the page. When the keyboard opens, the brand half shrinks so the field and the button stay visible (IME inset); the mark and wordmark stay.
- No username field: there is one user. If the builder's method needs a username, it goes above the password with the label _Identifiant_.
- No _Mot de passe oublié_ link: the owner resets it on the server with a one-line command that M1 adds and documents (see [Decisions](README.md#decisions)).
- No server address field: the server URL is part of the build.
- The field supports Android autofill (password managers) with the `password` autofill hint.

## Web layout

No sidebar. The top half of the window is the brand surface with the white mark and wordmark; below it, a centered column 360px wide on the `surface` page with the field and the button. Same content as Android. The page title (browser tab) is _Connexion – Pocket_.

```
┌──────────────────────────────────────────────────────────────┐
│██████████████████████████████████████████████████████████████│ brand surface, top half
│████████████████████████████ ⌓ ███████████████████████████████│ white mark (yellow bar)
│██████████████████████████ pocket ████████████████████████████│ white wordmark
│██████████████████████████████████████████████████████████████│
│                Mot de passe                                  │ label above
│                ╭──────────────────────────────╮              │ Pocket field, as on Android
│                │ ••••••••••••              ◉ │              │
│                ╰──────────────────────────────╯              │
│                ╭──────────────────────────────╮              │
│                │         Se connecter          │              │ primary button on its base
│                ╰──────────────────────────────╯              │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

The field is the same Pocket text field as on Android, label above ([Text field family](../components/pocket-controls.md#text-field-family)). It uses `autocomplete="current-password"` so browsers and password managers fill it. Same layout at every window class.

## Content hierarchy

The brand half and the wordmark tell you where you are; the field is the only thing to do. The button is the only `primary` control; the brand half is a surface, never a pill and never on a base, so it can't be mistaken for it.

## Components

[Text field family](../components/pocket-controls.md#text-field-family) (password, with the visibility toggle as an [icon button](../components/pocket-controls.md#icon-buttons)), [Buttons](../components/pocket-controls.md#buttons) (primary), [Progress and loading](../components/system-components.md#progress-and-loading). Wordmark and mark in white on the brand surface, per [07-iconography.md](../07-iconography.md#wordmark).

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

None beyond the button's press-down and the loading indicator. Success uses the default screen transition (fade through on Android, a view-transition cross-fade on web; [Transitions](../06-motion-haptics.md#transitions-between-screens)).

## Accessibility

- The page has one heading, _Connexion à Pocket_ (visually hidden; the wordmark is decorative and has the text alternative _Pocket_).
- Errors are announced as assertive live regions and linked with `aria-describedby`.
- The visibility toggle is a 48dp target.
- No time limit on typing.

## Copy

From [09-content.md](../09-content.md): _Mot de passe incorrect_, _Ta session a expiré. Reconnecte-toi._, _Le serveur ne répond pas. Réessaie dans un moment._, _Réessayer_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Connexion_, _Connexion à Pocket_, _Mot de passe_, _Se connecter_, _Identifiant_ (only if needed), _Indique ton mot de passe_, _Trop d’essais. Réessaie dans 5 minutes._, _Pas de connexion. Connecte-toi une fois en ligne._, _2 opérations attendent d’être envoyées._, _Afficher le mot de passe_, _Masquer le mot de passe_.
