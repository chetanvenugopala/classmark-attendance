# Release checklist

Before release:

- Run `npm ci`, `npm run vendor`, `npm run checkup`, and `npm test`.
- Verify Firestore rules and cross-user access behavior.
- Register production web and native App Check providers and monitor valid traffic.
- Configure production Gemini and App Check environment variables.
- Build and smoke-test a signed Android release.
- Verify authentication, sync, repeated-mark editing, imports, exports, reminders, and offline behavior.
- Review `go-live-checklist.md`, `SECURITY.md`, the privacy policy, and the dated project logs.
- Confirm release metadata, APK signing, artifact naming, and rollback contacts.
