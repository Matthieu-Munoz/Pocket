# Login (Connexion)

**Answers:** is this me?

Pocket has one user and runs on the public internet, so it needs a login (spec: *Login, In v1*). The screen is as small as a login can be: the wordmark, one password field, one button. The login method itself is the builder's call ([Left to the builder](../../spec/04-v1-scope.md#left-to-the-builder)): a password with a session on web, a long-lived token on Android. Pattern: [Authentication](../patterns.md#authentication).

Routes: Android `/login`, web `/login` (redirects to the requested page after success, `?next=/plan`).

## Entry points

- First launch on Android, or first visit on web.
- Session expired or token revoked: any screen redirects here with *Ta session a expiré. Reconnecte-toi.*
- *Se déconnecter* in [Settings](settings.md).

On Android, the token is long-lived: the owner should see this screen once per install, and again only after logging out.

## Android layout

```
┌──────────────────────────────────────────┐
│                                          │
│                                          │
│                                          │
│                 ⌓                        │ pocket glyph, Encre, 48dp
│               pocket                     │ wordmark
│                                          │
│                                          │
│  Mot de passe                            │
│  ┌────────────────────────────────────┐  │
│  │ ••••••••••••                    ◉ │  │ filled text field,
│  └────────────────────────────────────┘  │ show/hide trailing icon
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
- No username field: there is one user. If the builder's method needs a username, it goes above the password with the label *Identifiant*.
- No *Mot de passe oublié* link: the owner resets it on the server with a one-line command that M1 adds and documents (see [Decisions](README.md#decisions)).
- No server address field: the server URL is part of the build.
- The field supports Android autofill (password managers) with the `password` autofill hint.

## Web layout

A centered column, 360px wide, on the `surface` page; no sidebar. Same content: glyph, wordmark, field, button. The page title (browser tab) is *Connexion – Pocket*.

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│                           ⌓                                  │
│                         pocket                               │
│                                                              │
│                ┌──────────────────────────────┐              │
│                │ Mot de passe              ◉ │              │ outlined field (web)
│                └──────────────────────────────┘              │
│                ┌──────────────────────────────┐              │
│                │         Se connecter          │              │
│                └──────────────────────────────┘              │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

The field uses `autocomplete="current-password"` so browsers and password managers fill it. Same layout at every window class.

## Content hierarchy

The wordmark tells you where you are; the field is the only thing to do. The button is the only *Encre* element.

## Components

[Text fields](../components/system-components.md#text-fields) (password, with the visibility toggle as an [icon button](../components/system-components.md#icon-buttons)), [Buttons](../components/system-components.md#buttons) (filled), [Progress and loading](../components/system-components.md#progress-and-loading). Wordmark and glyph per [07-iconography.md](../07-iconography.md#wordmark).

## States

| State | What shows |
|---|---|
| **Empty** | Button enabled; pressing it with an empty field shows *Indique ton mot de passe* under the field. |
| **Submitting** | Button shows a small `LoadingIndicator` in place of its label, stays the same width, disabled. Field read-only. |
| **Wrong password** | Field in error state, *Mot de passe incorrect* under it; the field keeps its value, selected, so retyping replaces it. `REJECT` haptic. |
| **Too many attempts** (if the server rate-limits) | *Trop d'essais. Réessaie dans 5 minutes.* under the field; button disabled until then. |
| **Server unreachable** | *Le serveur ne répond pas. Réessaie dans un moment.* under the button; button label *Réessayer*. |
| **Offline (Android)** | *Pas de connexion. Connecte-toi une fois en ligne.* under the button. A logged-in app never shows this screen offline: the token is stored. |
| **Session expired** | Arriving from a redirect: a one-line note above the field *Ta session a expiré. Reconnecte-toi.* |
| **Unsent operations** (Android, after a forced logout) | Kept on the phone and sent after the next login; a note above the field: *2 opérations attendent d'être envoyées.* |
| **Success** | Android: Home (or Setup if nothing is set up). Web: `next` or `/`. No success message. |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Field | Type | Clears the error state on the first keystroke. |
| Visibility icon | Tap | Shows / hides the password. Label *Afficher le mot de passe* / *Masquer le mot de passe*. |
| *Se connecter* | Tap | Submits. |
| Keyboard action (Android IME *Done*) | Tap | Submits. |
| Back (Android) | Gesture | Leaves the app (nothing behind this screen). |

**Web keyboard:** focus starts in the field; `Enter` submits.

## Motion

None beyond the button's press shape morph and the loading indicator. Success uses the default screen transition (fade through on Android, instant swap on web).

## Accessibility

- The page has one heading, *Connexion à Pocket* (visually hidden; the wordmark is decorative and has the text alternative *Pocket*).
- Errors are announced as assertive live regions and linked with `aria-describedby`.
- The visibility toggle is a 48dp target.
- No time limit on typing.

## Copy

From [09-content.md](../09-content.md): *Mot de passe incorrect*, *Ta session a expiré. Reconnecte-toi.*, *Le serveur ne répond pas. Réessaie dans un moment.*, *Réessayer*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Connexion*, *Connexion à Pocket*, *Mot de passe*, *Se connecter*, *Identifiant* (only if needed), *Indique ton mot de passe*, *Trop d'essais. Réessaie dans 5 minutes.*, *Pas de connexion. Connecte-toi une fois en ligne.*, *2 opérations attendent d'être envoyées.*, *Afficher le mot de passe*, *Masquer le mot de passe*.
