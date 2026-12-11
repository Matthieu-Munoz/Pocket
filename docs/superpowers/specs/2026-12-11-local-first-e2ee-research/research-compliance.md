# Pocket: compliance research (Google Play, encryption rules, GDPR)

Researched 2026-12-11 by web search and page fetches. **This is not legal advice.** Where a point needs a lawyer, ANSSI's own answer, or a primary text I could not open, it says so. "Unverified" means I could not confirm it from a primary source for late 2026.

Context assumed: free personal budget app (no bank links, no payments), French solo developer, Android (Expo) on Google Play later plus a web app, EU VPS behind Cloudflare Tunnel, Google sign-in, end-to-end encryption (E2EE) with a key derived on the device from a passphrase or recovery phrase, optional Cloud Sync (off means data stays on the device), maybe PostHog and Sentry.

Access problems during research:

- cyber.gouv.fr (ANSSI) and legifrance.gouv.fr serve a bot check or CAPTCHA to automated clients. I did not get past it. ANSSI and décret content below comes from search-engine extracts of those pages and from law-firm summaries. The exact wording of Annex 1 of décret 2007-663 is **unverified**.
- Several PDFs (EDPB pseudonymisation guidelines, the CNIL mobile-app recommendation, the CNIL audience-measurement self-assessment) would not extract as text. Their content below comes from the CNIL's and EDPB's HTML pages and from secondary summaries, flagged where relevant.

---

## 1. Google Play

### 1.1 Data safety form

**What "collected" means.** Google defines "collect" as sending data off the user's device, including data sent by SDKs ([Play Console Help, Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).

**Data that never leaves the device.** You do not declare it. Google says data processed only on the device and not sent off it "does not need to be disclosed". Passing data to another app on the device counts as sharing ([same page](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).

- Pocket with sync off: the budget data stays undeclared, as long as no SDK (PostHog, Sentry) carries any of it off the device.

**End-to-end encrypted data.** This is exempt from disclosure. Google's test is that the data is unreadable by anyone but the sender and recipient, and must not be readable by any intermediary, "including the developer" ([same page](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).

- Pocket's synced ciphertext should meet this test if the server never holds or receives the key and nothing decrypts on the server.
- Interpretation, unverified: the "sender and recipient" are the same user on several devices or the web client. I found no Google example of single-user multi-device sync, but the definition does not exclude it.
- Anything the server can read is not covered by the exemption, for example a plaintext currency, category names or amounts kept for server-side features. Declare those.

**What Pocket would still declare.** Data types are defined on the [Data safety help page](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en).

- **Personal info → Email address** and probably **Name**, from Google sign-in, stored in clear on the server.
- **Personal info → User IDs**, for the account ID ("account ID, account number, or account name").
- **Financial info → Other financial info** ("such as user salary or debts") and **Purchase history**: only if any of this reaches the server or an SDK in readable form. With true E2EE, no. Note that Sentry breadcrumbs or PostHog event properties that contain amounts or category names would make this a yes.
- **App activity → App interactions**, if PostHog is used ("page visits", "sections tapped").
- **App info and performance → Crash logs** (stack traces) and **Diagnostics**, if Sentry is used.
- **Device or other IDs**, if PostHog or Sentry keeps a persistent installation or device ID. Pseudonymous data still counts: Google says diagnostics collected with a device ID must still be declared.

**Sharing versus service providers.** PostHog and Sentry acting on your instructions are "service providers", so their data transfer is not "sharing". An SDK that builds cross-customer advertising profiles would be sharing ([same page](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).

**Encrypted in transit.** The form asks whether "all of the user data collected" is encrypted in transit. Answer yes only if every off-device flow uses TLS: API through Cloudflare, PostHog, Sentry, Google sign-in ([same page](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)). The User Data policy also requires sending personal and sensitive data "using modern cryptography" ([User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)).

**Deletion question.** The form asks whether users can request deletion. A deletion badge also applies if data is automatically deleted or anonymised within 90 days ([Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).

**Ephemeral processing** (in memory only, for no longer than the real-time request) must still be entered in the form but is not shown on the listing. Pocket probably has none.

### 1.2 Account deletion requirement

Source: [Understanding Google Play's app account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) and the [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en).

- **Scope.** The requirement applies if the app lets users create an account. Sign-in with Google that creates a Pocket server account is in scope: the help page counts SSO among the ways of creating an account.
  - Accounts "created and operated entirely offline" are not app accounts. If Pocket allows a fully local mode without sign-in, that mode is out of scope.
- **In-app path.** Users must be able to delete their account and associated data from inside the app, prominently, for example in account settings.
- **Web resource.** You must also give a working URL, entered in the Data safety form, where users can request account and data deletion without reinstalling the app. It must name the app or developer as listed on Play and make the request path prominent.
- **What must be deleted.** The associated user data: "All user data indicated as collected in your data safety section is within scope." Ask service providers to delete too, for example the PostHog person, Sentry user data and any email provider.
- **Deactivation does not count.** Deactivating, disabling or "freezing" an account is not deletion ([User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)).
- **Retention.** Data may be kept for "security, fraud prevention or regulatory compliance". You must disclose that retention clearly, for example in the privacy policy. Disclose backup retention there as well (see section 4).
- **Pocket specifics.**
  - Server deletion means the account row, all ciphertext, sync metadata and sessions.
  - Separately, offer "erase data on this device", since local data is not on the server.
  - Deleting the server copy cannot remove copies on the user's other devices until they next sync. Say so in the deletion UI.

### 1.3 Privacy policy

Source: [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en).

- **Where.** A privacy policy link is required in the Play Console field and inside the app (link or text).
- **Format.** It must be on an active, public, non-geofenced URL, must not be a PDF, must not be editable, and must be clearly labelled as a privacy policy.
- **Content.** It must name the developer and give a privacy contact. It must list the data accessed, collected, used and shared, and who receives it. It must describe secure handling and give the retention and deletion policy. It must match the Data safety answers.

### 1.4 Financial features declaration

- **Who must file.** All developers with an app on Google Play must complete the Financial features declaration, including on closed and open testing tracks ([Provide information for the Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en)).
- **Answer for Pocket.** Apps with no financial features still file it, by declaring "My app doesn't provide any financial features."
- **The category list.** The categories are lending, banking, payments and transfers, BNPL and rewards, crypto and stock trading, crowdfunding, credit monitoring, financial advice, insurance, and "Other". "Personal finance management" or budgeting is not listed by name.
- **Reasoning.** A budgeting app with no bank links, payments, lending, trading or personalised advice matches none of the named categories. "My app doesn't provide any financial features" appears to be the right answer.
  - This is interpretation, not confirmed by Google text.
  - The [Financial Services policy](https://support.google.com/googleplay/android-developer/answer/9876821?hl=en) defines financial services broadly as "the management or investment of money", but sets no requirements for simple budgeting apps.
  - Avoid store copy or features that look like "personalised financial advice", which is a listed category.
- **Account type.** Third-party guides say Google steers "financial products and services" apps to **organisation** accounts ([choicely.com](https://www.choicely.com/blog/individual-vs-organization-developer-account)). I found no Google text applying this to a budgeting app with no financial features (unverified). The Financial Services policy page itself says nothing about account types.

### 1.5 Target API level

From the [Play Console target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en):

- **New apps and updates.** Since **31 August 2026**, new apps and updates (phone and tablet) must target **Android 16 (API 36)**. The optional extension to 1 November 2026 has expired.
- **Existing apps.** They must target API 35 or higher to stay available to new users on newer Android versions.
- **2027.** No requirement announced yet. By the usual pattern, expect API 37 around August 2027 (unverified).
- **Action.** Check that the Expo SDK 58 build sets targetSdkVersion 36.

### 1.6 Developer identity, testing and new 2026 rules

**Testing requirement for new personal accounts** ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)):

- Personal accounts created after 13 Nov 2023 must run a closed test with **at least 12 testers opted in continuously for the preceding 14 days**, then apply for production. Confirmed current; the page shows no change.
- The application asks about the test, the audience and readiness.
- If the app needs a login, you must give working test credentials. Google sign-in plus an E2EE passphrase means you must give reviewers a usable test account and its passphrase.
- Organisation accounts are exempt.

**Trader status (EU Digital Services Act and consumer law)** ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/17594752?hl=en)):

- **Deadline.** New accounts declare at creation. Existing accounts must declare **by 1 February 2027**.
- **Publication.** From 1 March 2027, traders' contact details are published. For individual traders this includes a phone number and address.
- **Non-trader.** A non-commercial hobby is "unlikely" to make you a trader. Ads, in-app purchases or a profit motive point to trader. For a non-trader, EU/UK users are told consumer-law rights do not apply.
- **Consequences.** Not declaring can block updates and remove the app worldwide.
- For a free, unmonetised Pocket, non-trader looks plausible. If Pocket later charges for sync, revisit. Google says it cannot decide this for you.

**Other 2026 Play policy changes** I checked show nothing specific to Pocket:

- [April 15](https://support.google.com/googleplay/android-developer/answer/16926792?hl=en): contacts and location permission policies, account transfer.
- [July 15](https://support.google.com/googleplay/android-developer/answer/17134731?hl=en): User Data rules also cover third-party AI integrations.
- [Oct 29](https://support.google.com/googleplay/android-developer/answer/18100766?hl=en): review manipulation, AI purchases.
- [Dec 9](https://support.google.com/googleplay/android-developer/answer/19029379): new **Product Requirements** for memory use (below P90 thresholds) and DEX optimisation (≥25% coverage for apps with over 10 MB of DEX), enforced from **15 Feb 2027** with "reduced visibility, update limits, or paused new installs".

### 1.7 Android developer verification (affects the sideloaded APK)

Sources: [developer.android.com/developer-verification](https://developer.android.com/developer-verification), [FAQ](https://developer.android.com/developer-verification/guides/faq), [June 2026 blog](http://android-developers.googleblog.com/2026/06/android-developer-verification.html), [limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution).

**Timeline:**

| Date             | What happens                                                                                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| August 2026      | Launch of developer APIs, limited-distribution accounts and the "advanced flow" for power users.                                                                                                                                                                              |
| **30 Sept 2026** | Enforcement starts, only for installs **from seven participating stores** in **Brazil, Indonesia, Singapore and Thailand**. The stores are Google Play, Galaxy Store, Xiaomi GetApps, OPPO, vivo, HONOR and Transsion Palm Store. Applies to certified devices on Android 8+. |
| **2027**         | Global expansion "for all apps on certified Android devices". No month published. One blog says January 2027; unverified.                                                                                                                                                     |

**Sideloading today.** The FAQ (updated 15 July 2026) says sideloaded apps and other stores are not yet affected, but you should verify before the 2027 global rollout.

**ADB installs are exempt.** Developers can always install unregistered apps with `adb install`.

**Advanced flow for users installing unregistered apps:**

- A one-time setup: enable developer mode, an anti-coaching check, restart, a **24-hour wait**, then biometric confirmation.
- After that, the user can enable installs from unverified developers for 7 days or indefinitely.
- Updates to unregistered apps fail if the advanced flow is turned off.

**Options for Pocket:**

1. Publish on Play with **Play App Signing**. Apps are then registered automatically ("99% of apps"), and the same package and key also cover sideloaded copies.
2. Android Developer Console **full distribution** account: government ID, **$25** fee.
3. **Limited distribution** account: free, no government ID, needs a Google payments profile with legal name and address and 2-step verification. It lets you share with **up to 50 devices** that each user authorises by QR code or link. Some older articles say 20; Google's page now says 50.

**Keep the signing key safe.** A lost signing key means you cannot register the package. Use the same package name and key for the APK and the Play build, or registration gets messy. My inference: with Play App Signing, Google holds the app signing key, so sideloaded APKs should be signed consistently with the Play-registered key. Check Play Console's verification page.

---

## 2. Encryption rules: supply, import and export

### 2.1 France: LCEN arts. 29-31 and 35, décret 2007-663 (ANSSI)

**Principle.** Using a cryptology product is free in France. **Supplying, importing, transferring within the EU and exporting** it require, "sauf exception", a formality with ANSSI. The **supplier** or first importer files it. These statements come from search extracts of ANSSI's [Contrôle réglementaire sur la cryptographie : démarches](https://cyber.gouv.fr/reglementation/reglementation-identite-confiance-numerique/controles-reglementaires-cryptographie/controle-moyen-de-cryptologie/controle-rglementaire-cryptographie-demarches/); the page itself is behind a CAPTCHA. Filing is now online through the "démarches numériques" platform ([ANSSI formulaires page](https://cyber.gouv.fr/reglementation/reglementation-identite-confiance-numerique/controles-reglementaires-cryptographie/controle-moyen-de-cryptologie/controle-reglementaire-cryptographie-formulaires/), via search extract).

**Three regimes under the décret:**

- **Exempt (Annex 1).** Annex 1 has around 15 categories, as summarised by [Deleporte Wentz Avocat (Aug 2026)](https://www.deleporte-wentz-avocat.com/en/actualite-logiciels-cryptographiques-comprendre-les-formalites-d-importation-et-d-exportation-aupres-de-l-anssi) and [Domanski Avocat (2022)](https://www.domanski-avocat.com/declaration-anssi-dune-application-mobile-integrant-un-outil-de-chiffrement). They include:
  - smart cards;
  - consumer radio and TV reception equipment;
  - consumer mobile and cordless phones whose encryption the user cannot access;
  - copy-protection;
  - banking equipment;
  - information-system administration tools;
  - imports for personal use or for development, validation or demonstration;
  - products limited to authentication or integrity;
  - weak keys (under 56-bit symmetric).

  Deleporte Wentz says Annex 1 "doit donc être vérifiée au cas par cas".
- **Declaration (chapter II, art. 3 and following).** This covers supplying in France a product that does **not exclusively** do authentication or integrity, which includes confidentiality encryption ([décret on Légifrance](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000646995); article 1 text via [LawPlayer](https://lawplayer.com/fr/article/LEGITEXT000006056084/LEGIARTI000006428306)).
  - File **at least one month before** supplying. If ANSSI does not object within that time, you may proceed.
  - The file has a technical and an administrative part, in French. The law allows ANSSI to ask for source code.
  - A supplier's declaration also covers its distributors.
  - Sources: [Deleporte Wentz](https://www.deleporte-wentz-avocat.com/en/actualite-logiciels-cryptographiques-comprendre-les-formalites-d-importation-et-d-exportation-aupres-de-l-anssi) and [Deleporte Wentz, import/export](https://www.deleporte-wentz-avocat.com/en/article-importation-et-exportation-de-moyens-de-cryptologie-une-liberte-qui-reste-encadree).
- **Authorisation.** This covers other exports and transfers.

**"Grand public" classification.** It is requested in the declaration and must be validated by ANSSI. Once granted, it lets the product be exported freely with no ANSSI export authorisation and no SBDU licence. It requires three cumulative conditions, set out in Annex 2 point 3:

- the product is commonly sold to the public "sans restriction";
- the cryptographic function cannot easily be changed by the user;
- the user can install it without significant support from the supplier.

Sources: [Deleporte Wentz](https://www.deleporte-wentz-avocat.com/en/actualite-logiciels-cryptographiques-comprendre-les-formalites-d-importation-et-d-exportation-aupres-de-l-anssi) and the ANSSI démarches page via search extract.

**Penalties for a supplier who fails to declare:** up to **1 year and €15,000** (LCEN), and €30,000 and 2 years for unauthorised export ([Deleporte Wentz](https://www.deleporte-wentz-avocat.com/en/article-importation-et-exportation-de-moyens-de-cryptologie-une-liberte-qui-reste-encadree); [Lagbd](https://lagbd.org/Cryptologie_:_une_r%C3%A9glementation_qui_reste_encadr%C3%A9e_(fr))). I found no reported enforcement against small app developers. [Next (2017)](https://next.ink/10408/103575-les-outils-chiffrement-face-a-declaration-a-anssi-exception-francaise) reports developers who do not ship on Apple platforms skipping the declaration "sans problème". That is not a legal basis.

**Does it apply to a free app by an individual?**

- I could not confirm from a primary source whether free distribution counts as "fourniture" (supply). The ANSSI FAQ wording "à titre gratuit ou onéreux" is **unverified**.
- An old FSF France note on the pre-2004 regime said free downloads could count as supply ([fsffrance.org](https://fsffrance.org/dcssi/dcssi.fr.html)).
- Nothing in the sources exempts individuals or free software as such.
- **Most likely reading:** Pocket's E2EE gives **confidentiality** and fits none of the Annex 1 categories as summarised. Publishing it to French users (Play, web app, APK) is then probably a **"fourniture" subject to prior declaration**.
- The declaration is free and online. A filing usually gets a confirmation (attestation) within about a month.
- **Ask ANSSI directly before launch** through the démarches platform or the contact on its regulation pages, or ask a lawyer. Ask specifically:
  - Does free distribution by an individual count as fourniture?
  - Does using OS or standard libraries (WebCrypto, libsodium, Android Keystore) change anything?
  - Does the "grand public" classification fit?
- **Cloud Sync is probably not a "prestation de cryptologie" (LCEN art. 31).** That article covers crypto operations performed "pour le compte d'autrui". With E2EE, the server holds no keys and does no crypto for the user. This is my reading and is unverified. Have ANSSI or a lawyer confirm it.

**App stores.** Apple asks for the ANSSI attestation for the French App Store ([Next](https://next.ink/10408/103575-les-outils-chiffrement-face-a-declaration-a-anssi-exception-francaise); [Domanski](https://www.domanski-avocat.com/declaration-anssi-dune-application-mobile-integrant-un-outil-de-chiffrement)). Google Play does not appear to ask (section 2.3).

### 2.2 EU dual-use regulation 2021/821

**Status.** Encryption items fall under Annex I **Category 5 Part 2** ("Information Security"). Annex I was replaced in full by **Delegated Regulation (EU) 2026/2288** (OJ 19 Nov 2026, in force 20 Nov 2026) ([LexLint summary](https://lexlint.io/l/eu-2021-821-annex-i-category-5-part-2-as-replace)). It earlier mentions 2025/2003. Read the consolidated text on [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2021/821) before relying on any note.

**Cryptography Note (Note 3 to Cat. 5 Part 2).** It releases items that meet all four conditions ([LexGO, Loyens & Loeff](https://www.lexgo.be/en/news-and-articles/2941-trade-controls-on-cryptography-products-how-shall-we-deal-with-the-mass-market-exemption)):

- generally available to the public by being **sold** from stock without restriction (retail, mail order, **electronic transactions**);
- the cryptographic function "cannot easily be changed by the user";
- designed for installation without substantial supplier support;
- details available to the authority on request.

**Free software:**

- Several commentaries say the **General Software Note does not release Category 5 Part 2 software**; Note 3 is used instead (search summary of the EUR-Lex text). Unverified on the exact wording in the 2026 Annex.
- Whether a **free** app counts as "sold" for Note 3 is **unclear in the text**. National authorities interpret it.
- **Electronic transmission of software outside the EU is an export** (Art. 2 of the regulation).

**Intra-EU transfers.** Category 5 Part 2 items move freely within the EU, except the few listed in Annex IV. Pocket would not be one of them. My understanding, unverified for the 2026 Annex IV.

**France ties the export question to ANSSI** ([ANSSI Contrôle export](https://cyber.gouv.fr/reglementation/reglementation-identite-confiance-numerique/controles-reglementaires-cryptographie/controle-export/), via search extract):

- With the "grand public" classification, export is free.
- Without it, export outside the EU needs ANSSI plus an SBDU licence.

**Practical reading.** Requesting "grand public" classification in the ANSSI declaration settles both the French and the EU export questions for downloads outside the EU. Confirm with ANSSI.

### 2.3 Google Play export compliance, and the US EAR

**Google Play has no equivalent of Apple's `ITSAppUsesNonExemptEncryption` flag.** Its [Export compliance](https://support.google.com/googleplay/android-developer/answer/113770?hl=en) page:

- says apps hosted on Google's **US servers** may be subject to US export law whatever the developer's nationality;
- lists the encryption sub-cases (mass market, publicly available, and so on);
- says "it's up to you to determine your compliance requirements";
- says Google blocks downloads to US-embargoed countries.

It mentions no Play Console form, no self-classification upload and no ANSSI step. A developer forum quotes a one-time acknowledgement during app setup that you have complied with US export law ([YoYo Games forum](https://forum.yoyogames.com/index.php?threads%2Fhelp-with-understanding-us-export-law-for-google-play-android-game.76571%2F=)). That is secondary.

**US EAR** ([BIS, Encryption items not subject to the EAR](https://www.bis.gov/learn-support/encryption-controls/encryption-items-not-subject-to-ear)):

- **Free mass-market apps.** "Free smartphone or computer apps" meeting the mass-market criteria are **not subject to the EAR once publicly available**. First they must be classified under 740.17(b)(1) as 5D992.c, by self-classification or a BIS request, done once.
- **Reporting.** The March 2021 BIS rule removed annual self-classification reporting for most mass-market apps. Reporting remains for mass-market "components" and their executable software ([Thompson Hine](https://www.thompsonhine.com/insights/bis-eliminates-most-mass-market-encryption-reporting-obligations/); [Wiley](https://www.wiley.law/alert-Commerce-Eases-Encryption-Export-Controls-Reporting-Requirements)).
- **Foreign-made items.** Those with less than de minimis US-origin content are not subject to the EAR. However, Google's page treats the Play-hosted binary as being in the US.
- Some older guides still say an annual self-classification report is needed for Play ([Cossack Labs](https://docs.cossacklabs.com/themis/regulations/us-crypto-regulations/)). That reflects the pre-2021 rules.
- **Practical reading.** For a free consumer app using standard algorithms (AES-GCM, XChaCha20, Argon2), document a one-page internal note that classifies it as mass-market 5D992.c, publicly available, so not subject to the EAR. File nothing. If you want certainty, ask BIS or an export lawyer (unverified for 2026 rule changes).

---

## 3. GDPR

### 3.1 Does E2EE change the controller's duties?

**The ciphertext is still personal data for Pocket.** Pocket's server stores ciphertext linked to an identified account (Google email and user ID) and handles the metadata in clear: account, timestamps, record counts and sizes, IP addresses through Cloudflare.

- **EDPB position.** Its draft [Guidelines 01/2025 on pseudonymisation](https://www.edpb.europa.eu/our-work-tools/documents/public-consultations/2025/guidelines-012025-pseudonymisation_en) (adopted for consultation 16 Jan 2025) says pseudonymised data that can be attributed with additional information, including cryptographic keys, "remains" personal data. Text summarised by [Hunton](https://www.hunton.com/insights/publications/edpb-advises-on-pseudonymisation-for-gdpr-compliance) and [Taylor Wessing](https://www.taylorwessing.com/-/media/taylor-wessing/files/germany/2025/01/tw25_edpb-guidelines-1-2025.pdf).
- **Final version.** As of late 2026 I found **no final version**: only v1.0 for consultation (unverified, from secondary sources).
- **CJEU, C-413/23 P _EDPS v SRB_ (4 Sept 2025).** The Court took a **recipient-relative** view: pseudonymised data is not automatically personal data for a recipient with no reasonable means to re-identify ([Clifford Chance](https://www.cliffordchance.com/insights/resources/blogs/talking-tech/en/articles/2025/09/pseudonymized-data-after-edps-v-srb.html); [Inside Privacy](https://www.insideprivacy.com/eu-data-protection/eu-court-of-justice-clarifies-the-concept-of-personal-data-in-the-context-of-a-transfer-of-pseudonymised-data-to-third-parties/)).
  - This does not help much for Pocket itself. Pocket knows whose ciphertext it is, and the data concerns that person.
- **Safe position.** Treat the encrypted blobs as personal data. Keep everything: legal basis (contract for sync), records of processing, privacy notice, processor contracts (VPS host, Cloudflare, PostHog, Sentry), transfer checks, rights handling, retention.

**Art. 32 security.** Art. 32(1)(a) names "pseudonymisation and encryption" as security measures. E2EE is strong evidence of appropriate security and of data protection by design (Art. 25). It does not replace other measures: TLS, server hardening, access control, logging, backups.

**Art. 34, telling users about a breach.** Not required if "the controller has implemented appropriate technical and organisational protection measures" that make the data "unintelligible", "such as encryption" ([Art. 34(3)(a)](https://gdpr-info.eu/art-34-gdpr/)).

- **Notifying the CNIL (Art. 33)** is also not needed when a breach is "unlikely to result in a risk". EDPB breach guidance says a confidentiality breach of data under state-of-the-art encryption with an uncompromised key may not need notifying ([Guidelines 9/2022](https://www.edpb.europa.eu/system/files/2022-10/edpb_guidelines_202209_personal_data_breach_notification_targetedupdate_en.pdf); [Guidelines 01/2021 examples, Case 10](https://www.edpb.europa.eu/system/files/2022-01/edpb_guidelines_012021_pdbnotification_adopted_en.pdf)). I could not extract the exact paragraph, so the wording is unverified.
- **Caveats for Pocket.**
  - The key comes from a passphrase. A leak of ciphertext plus salts lets attackers try passphrases offline. The exemption holds only with a strong KDF (Argon2id with solid parameters), enforced passphrase strength or a high-entropy recovery phrase, and no key material on the server.
  - Plaintext metadata (emails, account list) is **not** covered. A breach of the accounts table may still need notifying.
  - Document the breach assessment either way (Art. 33(5)).

### 3.2 Access and portability when the server cannot read the data

**Access (Art. 15).**

- Pocket must still answer access requests. It can provide the clear data it holds (account, metadata, logs) and describe the encrypted data.
- The readable copy has to come from the **client**. Provide an in-app **export** (CSV/JSON) that decrypts locally, and point access requests to it.
- I found no EDPB or CNIL text specific to E2EE access requests (unverified). This approach follows the general principle that the controller provides what it holds and facilitates the exercise of rights (Art. 12(2)).
- Art. 11 (controller cannot identify the data subject) does **not** apply: Pocket can identify the account.

**Portability (Art. 20).** Budget data the user typed is "provided by" the data subject and processed under contract, so it is in scope. A client-side export in a structured, common, machine-readable format (JSON/CSV) satisfies this in practice.

**CNIL mobile-app recommendation.** It recommends an in-app space for exercising rights ("centre de gestion des droits") ([BCLP summary](https://www.bclplaw.com/fr/events-insights-news/mobile-apps-what-does-the-cnil-recommend-from-a-privacy-perspective.html); [CNIL recommendation PDF, April 2025 version](https://www.cnil.fr/sites/cnil/files/2025-04/recommandation-applications-mobiles-modifiee.pdf)).

### 3.3 Data that stays only on the device (sync off)

- **CNIL position.** Processing kept local to the terminal, started by and under the control of the user, with no possible intervention by the publisher, can fall under the **household exemption**, "sans entraîner de responsabilité de l'éditeur" (search extract of the [CNIL mobile-app recommendation, 2025](https://www.cnil.fr/sites/cnil/files/2025-04/recommandation-applications-mobiles-modifiee.pdf); conditions per [CNIL Tables Informatique et Libertés 2026](https://www.cnil.fr/sites/default/files/2026-03/tables_il.pdf), via search extract).
- **What it means for Pocket.** With sync off, Pocket is likely not the controller for the budget data. It is still the controller for anything it receives: sign-in, analytics, crash reports.
- **What to keep in mind.** The exemption fails if an SDK sends any of that local data off the device.

### 3.4 CNIL mobile-app recommendation (Sept 2024, amended April 2025)

Sources: [CNIL announcement (EN)](https://www.cnil.fr/en/mobile-applications-cnil-publishes-its-recommendations-better-privacy-protection); [SDK guidance, 21 Jan 2025](https://www.cnil.fr/fr/applications-mobiles-comment-integrer-des-sdk-et-respecter-la-vie-privee-des-utilisateurs).

- **Who it covers.** Publishers, developers, SDK providers, OS providers and app stores. The CNIL said it would audit apps from spring 2025.
- **Information.** Must be "clear, accessible and presented at the right time". Have a privacy policy reachable before download, for example from the store listing.
- **Consent.** Required for processing not needed for the app to work. It must be as easy to refuse or withdraw as to give.
- **Permissions.** An OS permission is not consent.
- **SDKs.**
  - Configure SDKs so that nothing needing consent runs or reads or writes on the device before consent. The SDK should wait for a consent signal from the app.
  - Qualify each SDK's role (processor or controller) in the contract.
  - Get documentation of what each SDK actually sends.

### 3.5 Analytics (PostHog) and crash reporting (Sentry): consent

**Rule.** In France, reading or writing on the device (an SDK storing a distinct ID) needs consent under Art. 82 of the Loi Informatique et Libertés, unless an exemption applies. The CNIL applies this to mobile apps, as above.

**Audience-measurement exemption** ([CNIL, mesure d'audience](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience); [CNIL Sheet 16 (EN)](https://www.cnil.fr/en/sheet-ndeg16-use-analytics-your-websites-and-applications)):

- **Coverage.** The exemption explicitly covers "site web ou application mobile".
- **Mandatory conditions:**
  - the purpose is strictly audience measurement for the publisher alone;
  - the output is **anonymous statistics only**;
  - no cross-referencing with other processing and no transfer of non-anonymous data to third parties;
  - no tracking of the person's browsing across apps or sites;
  - no identifier shared across publishers.
- **Recommended:**
  - inform users and let them object (opt-out);
  - tracker lifetime of about 13 months with no automatic extension;
  - keep data for no more than 25 months;
  - truncate IPs (Sheet 16: drop the last byte).
- **Large tools.** "Most large audience measurement offerings do not fall within the scope of the exemption, regardless of their configuration."
- **Self-assessment.** Since July 2025, vendors can self-assess using a CNIL tool ([PDF](https://www.cnil.fr/sites/default/files/2025-07/outil_d_auto-evaluation_mesure_d_audience.pdf)). This is not a CNIL certification. The CNIL lists no approved products.

**PostHog** (no CNIL-validated configuration found; unverified):

- **Default setup needs consent.** A standard PostHog setup with `identify()` on the account, person profiles, session replay or autocapture of screens is individual-level analytics. It fails the exemption, so it needs **opt-in consent**.
- **Possible exempt setup.** A setup aimed at the exemption would use:
  - **PostHog Cloud EU** (Frankfurt), with IP capture disabled (the default on EU for new projects) ([PostHog GDPR docs](https://posthog.com/docs/privacy/gdpr-compliance));
  - `personProfiles: 'never'` and no `identify()` call;
  - no session replay or surveys, and `disableGeoip`;
  - a minimal set of anonymous events, with no amounts, categories or free text;
  - an in-app opt-out (`optOut()`) and mention in the privacy policy;
  - a short retention period ([PostHog React Native docs](https://posthog.com/docs/libraries/react-native)).
- **Caveats.**
  - The React Native SDK still keeps a distinct ID and device ID on the device, and PostHog could use data for its own purposes. Both are points the CNIL checks.
  - A competitor's blog claims PostHog's per-person timelines breach criterion 4.3 ([Wysistat](https://www.wysistat.net/ressources/blog/cnil-auto-evaluation-des-outils-de-mesure-daudience-pour-lexemption/)). Not authoritative.
  - **Safest choice:** ask for opt-in consent for PostHog. Otherwise ask PostHog for its CNIL self-assessment and document your configuration.

**Sentry:**

- **No exemption found.** No CNIL text exempts crash reporting from consent. Whether it is "strictly necessary" is debatable (unverified).
- **Lowest-risk setup:**
  - Sentry **EU region (Frankfurt)** ([Sentry docs](https://docs.sentry.io/organization/data-storage-location/));
  - `sendDefaultPii: false`;
  - scrub in `beforeSend`, with **no plaintext budget data** in breadcrumbs, state or messages;
  - no persistent user ID, or the account ID only;
  - accept Sentry's DPA ([Sentry GDPR](https://sentry.io/trust/privacy/gdpr-best-practices/)).
- **Why scrubbing matters.** Otherwise the E2EE claim and the Data safety answers become false.
- **Consent.** Either ask for consent along with analytics, or rely on legitimate interest with clear information and an opt-out. Get advice on that choice.

**Web app.** The same Art. 82 rules apply to cookies and localStorage. Note the EDPB's Guidelines 2/2023 on the technical scope of Art. 5(3) ePrivacy: SDK and pixel access to the terminal is in scope.

---

## 4. Account deletion and VPS backups

**Deadline.** Erasure must happen without undue delay and within one month, which can be extended to three for complexity ([CNIL, droit à l'effacement](https://www.cnil.fr/fr/comprendre-mes-droits/le-droit-leffacement-supprimer-vos-donnees-en-ligne)).

**Backups: there is no fixed legal period.**

- **CNIL controls, 2025** (results published **18 Feb 2026**) ([CNIL bilan](https://cnil.fr/fr/droit-effacement-bilan-cnil-action-europeenne)). Controllers struggled to set retention periods and to delete personal data "des sauvegardes". The CNIL gave **no backup-specific rule** and said EU-level practical guides would be considered.
- **EDPB 2025 coordinated action** (report Feb 2026) ([EDPB page](https://www.edpb.europa.eu/documents/coordinated-enforcement-framework/coordinated-enforcement-action-implementation-of-the-0_en); [Reed Smith summary](https://www.reedsmith.com/our-insights/blogs/viewpoints/102mm9l/edpb-report-on-the-right-to-erasure-key-takeaways-from-the-2025-coordinated-enfo/)). Half the regulators that responded worried about "no specific procedures for erasure" for backups. Some controllers never delete from backups or let deleted data come back on restore. Regulators asked the EDPB for **backup-erasure guidance**, not yet published as of this research (unverified).
- **ICO comparison** (UK, not binding in France) ([ICO right to erasure](https://ico.org.uk/for-organisations/guide-to-dp/guide-to-the-uk-gdpr/individual-rights/right-to-erasure)). Erasure is immediate on live systems. Data may stay in backups until overwritten on the normal cycle, if it is "put beyond use" and users are told.
- **Practitioner summaries** of the CNIL's expectations: a documented policy, deleted data made operationally inaccessible, no unjustified reactivation, and backups purged on their normal cycle. One cites a ~30-day rotation as acceptable ([rgpd-avocat-mizrahi](https://rgpd-avocat-mizrahi.com/blog/droit-effacement-defaillances-cnil-2026/); [Actecil](https://actecil-academy.eu/actualites-evenements/droit-effacement-rgpd-base-active-archivage-sauvegarde/)). These are secondary. Treat "30 days" as a reasonable market practice, **not** a CNIL rule (unverified). Restoring an old backup that brings deleted accounts back into production could itself be a breach.

**Suggested policy for Pocket:**

- Keep DB backups **encrypted at rest**: the content is already ciphertext, and the account table should be encrypted too.
- Use a short, documented rotation, for example daily backups kept 30 days, then overwritten or deleted.
- State the period in the privacy policy and the Play deletion page, which Google requires to disclose retention.
- Keep a **deletion journal** of deleted account IDs and timestamps, holding no other personal data. Re-apply it after any restore, before the restored DB goes live.
- Never use backups for anything except disaster recovery.
- **E2EE helps.** A deleted user's blobs in a backup can't be read by Pocket. But the email and account row in the backup are clear personal data, so the rotation limit still matters.

---

## 5. Items to confirm with a lawyer, ANSSI or the regulator

1. **ANSSI:** is free distribution of Pocket (Play, web, APK) by an individual a "fourniture" requiring declaration? Is "grand public" classification available? Is Cloud Sync a "prestation de cryptologie"? Ask ANSSI directly.
2. **EU export:** does a free app meet Note 3 ("sold")? Covered if ANSSI grants "grand public".
3. **Analytics:** can a PostHog configuration qualify for the CNIL exemption, and is crash reporting consent-free? A CNIL-practice lawyer, or simply use opt-in.
4. **Trader status (DSA):** non-trader if free; revisit if sync becomes paid.
5. **Backups:** the retention period is your call. Document it; watch for EDPB backup guidance.
