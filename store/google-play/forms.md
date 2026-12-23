# NOUS: Google Play forms and upload steps

Answers for every form Play Console asks for before the first release, matched to what the app really does (checked against the code in December 2026, version 0.10.1).

## What the app does with data (the facts the answers come from)

- All user data (tasks, projects, sessions, notes…) is stored in SQLite on the phone. There is no NOUS server.
- **Google Drive sync is optional** and off until the user turns it on. It writes one file (`lifeos-sync.json`) to the Drive **app-data folder** of the user's own Google account (scope `drive.appdata`), straight from the phone to Google. The developer never receives it.
- Signing in for sync also reads the account's **name, email and picture** (scopes `userinfo.email`, `userinfo.profile`), only to show which account holds the copy in Settings. They stay on the phone.
- Pictures and files added to notes stay on the phone: they are never part of Drive sync (only in exports the user makes).
- No analytics, no crash reporting, no ads, no tracking SDKs. The only Android permission is `INTERNET`.

---

## App content → Data safety

**Does your app collect or share any of the required user data types?** → **Yes**

> This is the cautious answer. The data goes only to the user's own Google Drive, never to the developer, so "No" could also be argued. With "Yes", the store page is complete and honest and a review cannot call it misleading.

**Is all of the user data collected by your app encrypted in transit?** → **Yes** (all Google API calls use HTTPS)

**Do you provide a way for users to request that their data is deleted?** → **Yes**: data on the phone goes when items are deleted or the app is uninstalled; the Drive copy goes with Google Drive → Settings → Manage apps → NOUS → *Delete hidden app data* (the privacy page explains both).

### Data types to tick

| Category → type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Personal info → **Email address** | Yes | No | Optional (only with sync) | App functionality, Account management |
| Personal info → **Name** | Yes | No | Optional (only with sync) | App functionality, Account management |
| Photos and videos, Files and docs → none (note attachments never leave the phone) | – | – | – | – |
| App activity → **Other user-generated content** (tasks, notes, projects) | Yes | No | Optional (only with sync) | App functionality |
| App activity → **Other actions** (focus sessions, logged time) | Yes | No | Optional (only with sync) | App functionality |
| Health and fitness → **Fitness info** (workout routines, sets and weights lifted) | Yes | No | Optional (only with sync) | App functionality |

For each one: **Processed ephemerally?** → No. **Required or optional?** → Optional: users can choose whether this data is collected.

Everything else (location, contacts, financial, health info, messages, files and docs, calendar, audio, device IDs, app info and performance, web browsing) → not collected.

---

## App content → other forms

| Form | Answer |
|---|---|
| **Privacy policy** | https://life-os-six-orcin-22.vercel.app/privacy.html |
| **Ads** | No, my app does not contain ads |
| **App access** | All functionality is available without special access (no login needed; Google sign-in is only for optional sync) |
| **Content rating** | Category: *All other app types*. Answer **No** to every question (no violence, sexual content, profanity, drugs, gambling, user-to-user chat or sharing, no location sharing, no purchases). Expected rating: Everyone / PEGI 3 |
| **Target audience** | 13 and over (13–15, 16–17, 18+; the owner's choice. Under 13 would add the Families policy) |
| **News app** | No |
| **COVID-19 tracing** | No |
| **Data safety** | As above |
| **Government app** | No |
| **Financial features** | None |
| **Health** | **Activity and fitness** only (the Fitness space logs routines, sets and weights; no medical features, sensors or Health Connect) |

---

## Upload steps, in order

1. **Create the developer account** at play.google.com/console: personal account, one-time US$25, identity check with an ID.
2. **Create app**: name `NOUS`, default language English (United States), App, Free.
3. **App signing (do this before the first upload, it cannot be undone):**
   - Recommended: **use the same key as the APK on GitHub**, so people who installed the APK can update from Play and Google sign-in keeps working. In *Setup → App signing* choose *Use a different key / Export and upload a key from Java keystore*, download Google's `pepk.jar` and its encryption key, and run the command Play shows on your own computer against the keystore in `android-signing/` (alias `lifeos`). Type the password yourself; never paste it anywhere else.
   - If Google makes a new key instead: copy the **SHA-1 of the app signing key** from *Setup → App signing* and add it as another Android OAuth client (package `io.github.malek2022hamed.lifeos`) in Google Cloud, or Google sign-in will fail in the Play version.
4. **Fill the forms** above (App content) and the **store listing** from `listing.md`, with `icon-512.png`, `feature-graphic.png` and the 8 screenshots.
5. **Closed testing → create track → upload `nous.aab`** (from the newest GitHub release `android-v<version>`, or the `nous-aab` artifact of the "Android app" workflow). Add a Google Group or an email list with **at least 12 testers** (aim for 15), share the opt-in link, and have each tester install it.
6. Keep at least 12 testers opted in for **14 days in a row**. Then *Dashboard → Apply for production* and answer the questions about the test.
7. After approval: **Production → Create release**, upload the newest `nous.aab`, roll out.

Each new upload needs a higher `versionCode` (in `android/app/build.gradle`). It goes up with every NOUS version, so the newest release's `nous.aab` is always ready to upload.
