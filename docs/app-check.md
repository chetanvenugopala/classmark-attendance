# Firebase App Check setup and rollout

Classmark sends App Check attestations with Firestore requests and its optional Gemini proxy requests. Authentication continues to identify the user; App Check verifies that requests come from a registered app. The checked-in code does not enable Firebase-side enforcement automatically because enforcement is a per-project production setting.

## Firebase project setup

Use Firebase project `attended-9480d` (project number `10955156934`) and register every app ID that will be allowed to access the shared Firestore database.

- **Web:** In Google Cloud, create a score-based reCAPTCHA Enterprise web key for the exact production and preview domains. Register it under Firebase Console → Security → App Check → Web app. Set `APPCHECK_SITE_KEY` to the public site key in Vercel Preview and Production. Run `npm run vendor` after changing it so the generated `www/vendor/app-check-config.js` reflects the setting. The key is public by design; do not use it as a server secret.
- **Android:** Register the Android app with Play Integrity in App Check. Link the Play Integrity API and configure the package `com.attendance.app` and signing certificates used for distribution. The Capacitor App Check bridge obtains native Play Integrity tokens and supplies them to the Firebase JavaScript SDK.
- **iOS:** If an iOS target is distributed, register its bundle ID with App Attest (DeviceCheck fallback as needed) in App Check. The same Capacitor bridge supplies native tokens to the JavaScript SDK.
- **Local web:** Use a development reCAPTCHA Enterprise key restricted to localhost and set `APPCHECK_SITE_KEY`. Do not add localhost to the production key. For web debug-token testing, set `APPCHECK_DEBUG=true`, rebuild with `npm run vendor`, and register the generated debug token in Firebase Console → App Check → the web app → Manage debug tokens.
- **Local native:** Set `APPCHECK_DEBUG=true` only for a local debug build. Install/run it, copy the debug token from native logs, and register it in Firebase Console under that platform app. Never ship a debug token or debug-provider release build.

Example local setup:

```sh
cp .env.example .env
# Replace with the development key created for your registered web app.
APPCHECK_SITE_KEY=your-dev-site-key APPCHECK_DEBUG=true npm run vendor
npm run dev
```

The site key is compiled into a generated, ignored asset by `npm run vendor`; rebuild it whenever the key or debug setting changes. The server reads `APPCHECK_ENFORCE` from `.env` for Gemini proxy behavior.

## Gemini proxy enforcement

The browser sends the current App Check token in `X-Firebase-AppCheck`. The Gemini API verifies its RS256 signature against Firebase's rotating App Check public keys and checks issuer, project audience, and expiration. During observation (`APPCHECK_ENFORCE=false`), missing and invalid tokens are logged and authenticated requests continue. With `APPCHECK_ENFORCE=true`, missing/invalid tokens receive HTTP 401, and a Firebase key-fetch outage receives HTTP 503. Set the variable in Vercel only after the deployment sends valid tokens consistently.

## Rollout and verification

1. Register web and native apps and configure their providers, keys, domains, and signing fingerprints. Build and distribute an App Check-capable version.
2. Keep Firestore enforcement off and Gemini `APPCHECK_ENFORCE=false`. Test signed-in sync and Gemini from web, Android, and iOS targets. Verify the Firebase Console App Check metrics show valid traffic for each app and investigate unverified traffic.
3. Register debug tokens for local and CI environments; confirm they appear as valid in metrics. Never use debug tokens for production users.
4. Enable Firestore enforcement in Firebase Console → Security → App Check → Cloud Firestore only after legitimate traffic is verified and old app versions have been retired or otherwise accounted for. Enforcement can take up to 15 minutes to take effect.
5. Set `APPCHECK_ENFORCE=true` for Vercel Production. Confirm valid Gemini requests succeed, then submit requests with missing and malformed tokens and confirm HTTP 401. Simulate a verifier key outage in an isolated test and confirm the route fails closed with HTTP 503.
6. Confirm an authenticated but cross-user Firestore request is still rejected by Firestore Security Rules. App Check is an additional control and does not replace user authorization.

Keep a rollback path: turn off Firestore enforcement in the Firebase Console and set `APPCHECK_ENFORCE=false` if legitimate users are blocked. Re-enable only after diagnosing provider registration, signing certificates, domains, and client version coverage.
