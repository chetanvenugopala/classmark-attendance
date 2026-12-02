# Classmark Wiki

Classmark is a web and Android attendance tracker. It stores attendance records locally, optionally syncs a signed-in user’s workspace to Cloud Firestore, and provides reports, timetable tools, reminders, imports, and optional Gemini-assisted extraction.

## Wiki pages

- [Project overview](Project-Overview.md)
- [Local development](Local-Development.md)
- [Attendance data model](Attendance-Data-Model.md)
- [ERP import boundary](ERP-Import-Boundary.md)
- [Firebase and App Check](Firebase-App-Check.md)
- [Gemini proxy](Gemini-Proxy.md)
- [Android APK builds](Android-APK-Builds.md)
- [Testing and troubleshooting](Testing-and-Troubleshooting.md)
- [Release checklist](Release-Checklist.md)

## Repository entry points

- `www/index.html` — primary application UI and attendance behavior.
- `www/firebase-sync.js` — Firebase Authentication and Firestore synchronization.
- `api/gemini/` and `lib/` — server-side Gemini proxy and token validation.
- `.github/workflows/build-apk.yml` — Android build workflow.
- `go-live-checklist.md` — production readiness checklist.
- `problems and updates/` — dated project history.
