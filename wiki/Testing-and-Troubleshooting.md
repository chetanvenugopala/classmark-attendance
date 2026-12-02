# Testing and troubleshooting

Run:

```bash
npm run checkup
npm test
git diff --check
```

The tests cover repeated attendance marks, App Check token verification, Gemini App Check enforcement, and Gemini proxy validation.

The health check also validates generated App Check configuration, server-side App Check verification, the browser day-record helper, and all local HTML references.

Common checks:

- Missing vendor assets: run `npm run vendor`.
- Firebase sync unavailable: verify authorized domains, Firebase configuration, and network access.
- Gemini unavailable: check the server key and authenticated ID token.
- App Check rejection: verify provider registration, site key, native signing fingerprints, debug-token registration, and client version.
- APK failure: identify the first failed workflow step and inspect its complete log.
