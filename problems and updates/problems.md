# Problems overcome and stability record

## December 25, 2026 — Reset says when the cloud was not cleared

- The reset write could fail (offline, App Check, rules). The toast still said "All data cleared", so the user could not tell that the cloud copy kept the subjects.

## December 25, 2026 — Sync guard always resets

- The remote-apply guard was cleared only on the normal path. An error inside the page callback left it on, and every later save on that device returned early.

## December 24, 2026 — Cloud changes during a local save

- A change from another device that arrived while a local save was waiting (650 ms) was ignored. It could show up late, or not until the next sync.

## December 24, 2026 — Bundled sync file was stale

- The browser runs `www/vendor/firebase-sync.js`, not `www/firebase-sync.js`. The bundle was built before the cloud reset fix, so reset cleared only this device.
- Nothing failed the build when a bundle was older than its source, so the stale file passed every check.

## December 24, 2026 — Internal sync and server optimizations

- Sync status updates looked up the same page elements on every call.
- Cloud writes normalized the settings twice to compare with the last synced copy.
- The local server rebuilt fixed path and host values on every request.
- App Check and Firebase token checks parsed the same public keys on each request.
- The Gemini proxy rebuilt the allowed model list on every request.

## December 26, 2026 — Review of internal optimizations

- The single-pass attendance total counted empty slots in a sparse marks array as classes. The earlier flatten call skipped them.

## December 23, 2026 — Internal core optimizations

- Attendance totals copied every dated mark into two temporary arrays on each call.
- Cloud workspace merging searched the remote subject list again for every subject.
- Allowlist checks for settings, widgets, and glyph values scanned arrays instead of using sets.

## December 22, 2026 — Reset removes cloud data

- Reset all data cleared only this device, so the synced subjects came back on sign-in or on another device.
- A merge put older cloud subjects back after a reset because it united both lists without a reset time.

## December 17, 2026 — Export layout

- Long subject lists ran past the bottom of the PDF page.
- Merged cells in the Excel Insights sheet were on the wrong rows.

## December 16, 2026 — Home screen fixes

- The glyph animation rebuilt every home card each 650 ms.
- The latest attendance widget showed Present if any class had ever been present.
- The marking date stayed on the previous day after midnight.

## December 14, 2026 — Sign-out, key rotation and local server

- Sign-out waited indefinitely for a cloud write while offline.
- An invalid Gemini key returned as HTTP 400 did not rotate to the next key.
- A malformed URL crashed the local preview server.

## December 14, 2026 — Attendance guidance off-by-one

- Floating point rounding made some "attend N more" and "can skip N" results wrong by one, for example 3 of 5 at an 80% target.

## December 14, 2026 — Swipe directions

- Onboarding, README and the UI overview said swipe left marks present. The app marks present on a right swipe.

## December 5, 2026 — Mobile timetable day picker

- Replaced the in-card custom weekday menu with the browser's native day picker for the timetable form, preventing the options from covering nearby settings content.

## December 3, 2026 — Schedule day picker overlap

- Fixed the weekly timetable day picker so its menu opens upward when it would run below the viewport.
- Allowed the timetable card to show the picker above adjacent content while keeping the option list scrollable.

## December 3, 2026 — Class schedule weekday overlap

- Shortened weekday labels in saved schedule rows to three-letter abbreviations so long names no longer run into course names on narrow screens.
- Kept full weekday names available to assistive technology and in the remove-class action labels.

## December 3, 2026 — Android build Maven Central rate limiting

- Updated the Android build workflow to retry Gradle dependency resolution up to two additional times when Maven Central returns HTTP 429, with backoff between attempts.
- Other Gradle failures still stop the job on the first attempt.

## December 3, 2026 — Content Security Policy rollout

- Added a Content-Security-Policy-Report-Only header for Vercel and the local preview server, with a baseline directive set and hashes for the page's inline scripts.
- Added checkup validation for script hashes, required directives, report-only rollout state, and matching Vercel/server configuration.
- Documented current inline HTML/CSS use, third-party origins, and the steps needed before enforcement. Inline styles remain allowed pending a UI cleanup.

## December 3, 2026 — Missing behavioral test coverage

- Added Node.js behavioral tests for attendance totals and target guidance, cloud workspace merging, import parsing, Firebase authentication error messages, and reminder notification ID filtering.
- Moved the tested pure logic into `www/workspace-core.js` so the browser app and Node tests use the same functions.
- Updated GitHub Actions to run `npm test` alongside the existing checkup and documented both local commands.

## December 2, 2026 — Firebase App Check rollout

- Added web reCAPTCHA Enterprise App Check and native Capacitor App Check token bridging for Firestore.
- Added Firebase App Check JWT verification to the Gemini proxy with observation mode and opt-in enforcement to support staged rollout.
- Documented local, development, and production provider setup, monitoring, enforcement, rollback, and expected rejection behavior.
- Added App Check token and endpoint enforcement regression tests and a project Code of Conduct.
- Production provider registration, valid traffic metrics, and service enforcement remain external Firebase Console steps and are not verified by repository changes.

## December 2, 2026 — Repeated attendance marks on a day

- Fixed the day editor replacing every mark on a date when adding or changing attendance.
- Added per-mark change and remove controls; Clear this day removes all marks for that date.
- Updated the subject edit calendar to change or remove one mark while preserving other marks on the same date.
- Added regression coverage for editing, adding, removing, and clearing repeated marks.

## 29 November 2026 — Startup and subject-entry polish

- Added an eight-second Firebase startup fallback so an unavailable authentication service cannot leave the workspace permanently on the loading screen.
- Removed the browser zoom restriction from the viewport metadata so users can zoom Classmark for accessibility.
- Added clear, inline duplicate-name and required-name feedback when adding a subject.
- Added keyboard Enter-to-sign-in handling for the email and password fields.

**Release candidate:** Classmark v1.0.7
**Repository status:** Private; prepared as the most stable candidate to date. Candidate Android build passed on the review branch; main merge and release approval are still pending.

This log consolidates the problems documented in tracked commits and the previous project notes. It records confirmed fixes, not every unrecorded local incident. The release candidate adds notification error reporting, serialized rescheduling, reminder-owned cancellation, and tap-to-Home routing.

## v1.0.7 stability-candidate fixes

- Fixed browser notification permission requests and delivery failures being silently ignored; failures are now reported and the in-app reminder remains available as a fallback.
- Fixed Android local-notification reschedules running concurrently, which could cancel or replace a newer schedule; scheduling now runs serially.
- Limited reminder cancellation to Classmark reminder IDs instead of cancelling every pending local notification.
- Added a validated reminder payload and action handler so tapping a Classmark reminder opens the Home attendance view.
- Added visible handling for missing Android notification support, denied permission, schedule errors, and tap-handler registration errors.
- Confirmed the source logo and web icon assets have been tracked unchanged since the initial app import; the existing Class Mark artwork remains the source for Android, PWA, favicon, and in-app use.
- Generated Android metadata from the release package version (`versionName` 1.0.7 and `versionCode` 10007), and named the downloadable APK `classmark.apk`.
- Passed the Android build workflow on the review branch; no GitHub Release or release tag has been created.

This project evolved from a local attendance prototype into a synced web and Android app. The main problems solved were:

## Glyph editor follow-up fixes — 24 November 2026

- Fixed text Block rendering by sampling text color instead of canvas alpha, so the background no longer lights every dot.
- Added named animation frame behavior for creature, bot, graph, and motion glyph presets.

- Fixed the glyph editor allowing the Home glyph to disappear because `glyphEnabled` and the legacy Home-card flag could become inconsistent; On/Off remains user-controlled and both flags now stay synchronized.
- Added the missing reference-style glyph presets: bots, ghost, equalizer, orbit, cat, rocket, fish, UFO, alien, bat, heartbeat, bounce, rain, spinner, ripple, DNA, and clock.
- Reworked the Heart preset into a centered, visible 20×10 pattern.
- Replaced the short hand-written text bitmap behavior with canvas rasterization so typed letters, numbers, punctuation, symbols, and other keyboard characters render into the dot grid.
- Prevented glyph preset overflow by making the preset list scroll inside the editor and sizing the editor panel for smaller screens.
- Changed custom drawing from click-only toggling to smooth paint-board drawing with pointer interpolation, so fast mouse, touch, and stylus swipes do not skip dots.
- Removed the distracting bright/dull pulse animation; Home glyphs now use a stable appearance with a subtle hover/press interaction.

## Home dashboard customization — 24 November 2026

- Added a configurable Home dashboard with up to ten selectable graph and insight widgets instead of limiting the Home view to four cards.
- Added responsive grid rules for mini phones, standard phones, long phones, tablets, and laptop-width screens so widgets wrap without overlap or horizontal overflow.
- Kept widget choices local to the user settings and limited the active selection to ten to protect small-screen readability and performance.

- Parsed pasted, unstructured campus attendance text into reliable course records.
- Calculated attendance from present and absent counts instead of trusting pasted percentages.
- Added timetable photo import, timetable editing, daily reminders, and configurable reminder times.
- Added clean PDF and Excel exports with summaries, insights, charts, and timetable sheets.
- Added Firebase email/password, phone authentication, Firestore sync, and multi-device workspace merging.
- Added Google sign-in for the web app and configured the Android Firebase app, OAuth client, SHA-1, and SHA-256 certificates.
- Fixed the Android APK opening an unreachable `localhost` URL during authentication.
- Kept native Android authentication stable by hiding the unfinished Google button in the APK while retaining email and phone login.
- Kept Google, email, and phone login available on the web app.
- Fixed dark mode, glass/matte/normal interface styles, font styles, responsive layouts, and touch interactions.
- Fixed mobile overflow, bottom navigation spacing, and the first-screen drag interaction.
- Removed the floating plus action from the bottom-right UI.
- Improved release automation, Android workflow compatibility, Firebase configuration injection, and APK publishing.
- Added release assets, update history, README links, and reproducible Android builds.

## Work completed on 19 November 2026

- Restored the full animated Glyph editor with presets, colors, text/initials mode, and a custom dot canvas; its Home card can be enabled or disabled and the remaining Home cards reflow into the available space.
- Made all four Home cards editable and restored persistent Add class access, plus the inline Add subject row below the subject list.
- Added a visible portal-paste entry point, local Attended/Total table parsing, Gemini consent before fallback processing, and a retry/manual fallback for temporary Gemini errors.
- Added Edit subject validation so blank names and attended counts above total are shown inline and cannot be saved.
- Fixed the Glass mode document width so animated surfaces no longer create a visible right-side scroll gap.
- Added the privacy-policy page and visible links in the login and Settings surfaces, plus account deletion for the Firebase Auth account and synced Firestore workspace.

The earlier floating-plus removal was a temporary intermediate state; the current UI restores the persistent Add class control and documents it above.

## Work completed on 18 November 2026

- Fixed class reminder scheduling so changing reminder settings, reminder time, or timetable data reschedules notifications immediately.
- Fixed browser reminder fallback so an unavailable notification permission does not incorrectly mark a reminder as already delivered.
- Improved the Glass interface with moving ambient highlights, frosted surfaces, and clearer contrast across the UI.
- Kept Matte and Normal styles readable instead of allowing theme styles to collapse into an all-black screen.
- Verified the JavaScript syntax and installed dependencies with `npm ci --ignore-scripts`.
- Updated the root package version and corrected the published package version used by GitHub Packages.
- Removed the incorrect `v1.0.5` release and rebuilt the single `v1.0.4` release from the corrected commit.
- Confirmed the GitHub Packages workflow completed successfully.
- Built the Android APK successfully through GitHub Actions and attached `app-debug.apk` to the `v1.0.4` GitHub release at that time; GitHub no longer lists v1.0.4 as a published release.
- Documented the release fixes, including reminders, theme fixes, package publishing, and APK delivery.

## Release verification

- The latest published GitHub Release is [Classmark v1.0.3](https://github.com/chetanvenugopala/classmark-attendance/releases/tag/v1.0.3).
- The repository also contains a v1.0.6 tag, but GitHub does not list a published release for that tag. v1.0.7 is the next unique candidate tag; it remains unpublished pending explicit approval.
- Candidate CI: [Android build run 44663156874](https://github.com/chetanvenugopala/classmark-attendance/actions/runs/44663156874) passed and uploaded the `attendance-apk` artifact containing `classmark.apk`.
- Main is protected by a required code-owner approval; the candidate PR cannot be merged until that review is recorded.
- Release assets and workflow runs must be rechecked at publication time; historical links in older notes are not evidence of current availability.

## Web Google sign-in failure — 15 December 2026

- Google sign-in on `classmark--mauve.vercel.app` initially failed with Firebase `auth/unauthorized-domain`.
- The web Firebase configuration contained an outdated web app ID; it was updated to the active app ID `1:10955156934:web:9d36c43faa03b4405116c7`.
- Added `classmark--mauve.vercel.app` to Firebase Authentication → Settings → Authorised domains.
- Retested the live flow: the Google account chooser now opens without the unauthorized-domain error. The missing `APPCHECK_SITE_KEY` warning is separate from authentication.

## Current known limitation

Native Google sign-in is intentionally hidden in the APK until a production signing certificate is used. Email/password and phone sign-in work in the APK. Google sign-in remains available on the web app.

The Android Firebase configuration is supplied through the encrypted `GOOGLE_SERVICES_JSON` GitHub Actions secret. A previously exposed API key was removed from tracked source/configuration; any key that was publicly exposed should also be revoked and replaced in Google Cloud/Firebase.

## Validation limitations

- The repository has no configured lint or test suite; local JavaScript and Python syntax checks, workflow YAML, documentation links, package versions, and native icon/version generation were verified directly.
- The installed production dependency graph reports seven npm audit advisories (one critical, five high, one moderate). Automated remediation would force major dependency changes, and the audit reports no fix for SheetJS `xlsx`; this was not changed in the release candidate.
