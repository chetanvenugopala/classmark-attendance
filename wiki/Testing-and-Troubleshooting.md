# Testing and troubleshooting

Run the behavioral suite and structural check separately:

```bash
npm run checkup
npm test
git diff --check
```

`npm test` uses Node's built-in test runner and covers attendance totals and target guidance, cloud workspace merge behavior, local attendance import parsing, Firebase authentication error mapping, reminder ID filtering, repeated day marks, App Check token and enforcement behavior, and Gemini proxy validation. It does not call Firebase, Android notification services, or external APIs; those integrations still need platform-level verification.

The health check also validates generated App Check configuration, server-side App Check verification, the browser day-record helper, and all local HTML references.

Common checks:

- Missing vendor assets: run `npm run vendor`.
- Firebase sync unavailable: verify authorized domains, Firebase configuration, and network access.
- Gemini unavailable: check the server key and authenticated ID token.
- App Check rejection: verify provider registration, site key, native signing fingerprints, debug-token registration, and client version.
- APK failure: identify the first failed workflow step and inspect its complete log.
