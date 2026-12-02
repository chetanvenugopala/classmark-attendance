# Android APK builds

The `Build Android APK` workflow:

1. Installs Node, Java, Python, and npm dependencies.
2. Runs `npm run checkup`.
3. Installs Pillow and generates the Android platform with Capacitor.
4. Writes the `GOOGLE_SERVICES_JSON` secret into the Android project.
5. Applies `scripts/patch_android.py`.
6. Runs `npx cap sync android` and Gradle `assembleDebug`.
7. Verifies the APK certificate and uploads `classmark.apk`.

If a build fails, inspect the first failed step. A failure before Gradle is usually dependency installation, project checkup, Pillow, Firebase secret configuration, or Capacitor generation. A Gradle failure should be diagnosed from the first compiler or dependency error rather than the final summary line.
