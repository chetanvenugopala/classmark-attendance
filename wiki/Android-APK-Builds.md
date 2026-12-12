# Android APK builds

The `Build Android APK` workflow:

1. Installs Node, Java, Python, and npm dependencies.
2. Runs `npm run checkup`.
3. Installs Pillow and generates the Android platform with Capacitor.
4. Writes the `GOOGLE_SERVICES_JSON` secret into the Android project.
5. Applies `scripts/patch_android.py`.
6. Runs `npx cap sync android` and Gradle `assembleDebug`; the runner-generated debug key is not stored in the repository.
7. Uploads the debug-only `classmark.apk` artifact.

Tag releases additionally require these GitHub Actions secrets: `ANDROID_KEYSTORE_BASE64` (base64-encoded upload keystore), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The workflow decodes the keystore into the ephemeral runner's temporary directory, builds a signed release APK and AAB, and publishes those release artifacts. Configure Play App Signing before distributing an AAB. Never commit a keystore or put its password in the repository.

The old `keystore/debug.keystore` was committed and its default credentials were public. Removing it from the current branch does not erase it from Git history or make existing installs update-compatible. Repository owners must review Firebase/Google OAuth signing fingerprints and replace any production signing configuration with a newly protected key; this requires the corresponding Firebase and Play Console access.

If a build fails, inspect the first failed step. A failure before Gradle is usually dependency installation, project checkup, Pillow, Firebase secret configuration, or Capacitor generation. A Gradle failure should be diagnosed from the first compiler or dependency error rather than the final summary line.
