# Testing and troubleshooting

Run the behavioral suite, Firestore emulator rules suite, and structural check:

```bash
npm run checkup
npm test
npm run test:rules
git diff --check
```

`npm test` uses Node's built-in test runner and covers attendance totals and target guidance, cloud workspace merge behavior, local attendance import parsing, Firebase authentication error mapping, reminder ID filtering, repeated day marks, App Check token and enforcement behavior, Gemini proxy retry classification, and PDF/spreadsheet exports. `npm run test:rules` starts the Firestore emulator and checks owner access, valid writes, malformed settings, and schema bounds. Android notification services and deployed Firebase integrations still need platform-level verification.

CI also runs `npm run audit:security`. It blocks on advisories affecting jsPDF or SheetJS and reports unrelated advisory-affected packages as non-blocking warnings. jsPDF is pinned to 4.2.1. The npm registry's SheetJS `xlsx@0.18.5` has no patched registry release for [GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) and [GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9); the app now uses the fixed 0.20.3 archive from SheetJS's official CDN. The current app only writes spreadsheets (`XLSX.write`) and does not parse user-supplied workbooks; do not add workbook-reading features without reviewing the parser's security and size limits.

The health check also validates generated App Check configuration, server-side App Check verification, the browser day-record helper, and all local HTML references.

Common checks:

- Missing vendor assets: run `npm run vendor`.
- Firebase sync unavailable: verify authorized domains, Firebase configuration, and network access.
- Gemini unavailable: check the server key and authenticated ID token.
- App Check rejection: verify provider registration, site key, native signing fingerprints, debug-token registration, and client version.
- APK failure: identify the first failed workflow step and inspect its complete log.
