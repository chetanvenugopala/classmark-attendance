# Content Security Policy

Classmark currently sends `Content-Security-Policy-Report-Only`. This lets browsers report violations in developer tools without blocking the app while the origin list is being confirmed. The policy is applied by Vercel and by the local Node preview server.

## Resource inventory

- `www/index.html` has three inline scripts: two small bootstrap/telemetry blocks and one application block. `scripts/csp-policy.json` allows them using exact SHA-256 hashes. Local scripts include the Firebase bundle, PDF and spreadsheet libraries, Capacitor helpers, day-record helpers, and workspace core.
- The page builds UI with `innerHTML` in renderers for subjects, stats, history, glyphs, imports, and settings. Review each sink when changing it; escape untrusted values in HTML contexts or assign them through `textContent`.
- Inline CSS and style attributes are used throughout the page, including runtime style updates. `style-src 'unsafe-inline'` remains temporarily necessary. The policy does not allow inline script, `eval`, or plugin objects.
- Third-party origins are limited to Google Fonts, Firebase/Google APIs and Firebase domains, Google reCAPTCHA used by App Check, and Vercel Insights (served from the app's own `/_vercel/` path). User-selected remote images may need an explicit `img-src` origin if remote loading is introduced; current imported images use local data/blob URLs.

## Updating the policy

1. Re-run `npm run checkup`; `scripts/check-csp.mjs` verifies every inline script hash, checks required baseline directives, requires report-only mode, and checks that Vercel and local serving match the canonical policy. If it reports a missing hash after an inline-script change, add the reported SHA-256 hash to `scripts/csp-policy.json` and copy the updated policy value to `vercel.json`, then rerun the checkup.
2. Preview the app through Vercel Preview or `npm run dev`. Open browser developer tools, exercise sign-in, importing, settings, reminders, and the main attendance screens, then review CSP violation reports in the Console. Add only origins needed by a confirmed feature.
3. When considering enforcement, remove inline script blocks or give them per-response nonces; keep hashes synchronized for any remaining static inline scripts. Reduce inline styles and `style` attributes before removing `unsafe-inline` from `style-src`.
4. Review production and preview behavior with the maintainers, then change the header to `Content-Security-Policy` in the canonical JSON and the validation rule in the same change. Do not enable enforcement while violations remain unexplained.

The current report-only header does not block resources. Inline style allowances remain the main known broad source allowance and are tracked for later cleanup. These response headers cover web hosting and the local Node preview; packaged Capacitor WebViews do not receive HTTP response headers for their bundled page and need a separate native rollout plan before enforcement there.
