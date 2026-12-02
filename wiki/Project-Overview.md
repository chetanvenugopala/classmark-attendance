# Project overview

Classmark has three runtime layers:

1. The browser application in `www/` handles attendance entry, repeated marks, editing, statistics, exports, timetable data, reminders, and local settings.
2. Firebase Authentication and Cloud Firestore provide optional signed-in sync. Firestore rules limit each user to their own workspace.
3. The Gemini proxy in `api/gemini/` and `server.js` accepts authenticated requests, protects the provider key, applies request limits, and optionally verifies App Check.

The Android app is generated with Capacitor from the same `www/` assets. Native patches add Android-specific permissions, widgets, icons, and release configuration during CI.

The application supports local parsing first. Gemini is an optional fallback for complex attendance tables, screenshots, and timetable photos, with a review step before applying results.
