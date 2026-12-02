# Local development

```bash
npm ci
npm run vendor
npm run checkup
npm test
npm run dev
```

Open `http://localhost:8000`. Copy `.env.example` to `.env` for local server configuration. Keep Gemini keys and Android Firebase configuration out of Git.

`npm run vendor` creates the browser vendor bundles and App Check configuration asset. Run it again when App Check environment values change.

The local server provides the Gemini endpoints and serves the `www/` directory. Basic attendance parsing works without a Gemini key.
