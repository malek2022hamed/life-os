# Life OS for Android

The Android app is a Trusted Web Activity: a thin native shell that opens the live site
(https://malek2022hamed.github.io/life-os/) full screen in Chrome. Data still lives on the
device, Google sign-in works as on the web, and every site update reaches the app without
a new APK.

- `twa-manifest.json` describes the app (package id, name, colours, icons, version).
- `.github/workflows/android.yml` generates the project with Bubblewrap, builds it, signs it
  and attaches `life-os.apk` to a GitHub release.
- The signing key is kept out of the repo, in the repository secrets
  `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD`. Keep a private backup of it:
  every later version must be signed with the same key, or phones refuse the update.

To release a new version, raise `appVersionCode` (and `appVersionName`) and push.
