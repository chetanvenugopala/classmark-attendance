# Firebase and App Check

Firebase Authentication identifies the signed-in user. App Check provides a separate attestation that requests originate from a registered Classmark app.

- Web uses a reCAPTCHA Enterprise provider.
- Capacitor native builds use the native App Check bridge and connect its token to the Firebase JavaScript SDK.
- Firestore enforcement is enabled in Firebase Console after valid traffic has been observed.
- Gemini proxy verification is controlled by `APPCHECK_ENFORCE`.

See [docs/app-check.md](../docs/app-check.md) for provider registration, debug tokens, monitoring, enforcement, rejection behavior, and rollback.
