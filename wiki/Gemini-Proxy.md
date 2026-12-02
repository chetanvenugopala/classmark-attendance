# Gemini proxy

The browser sends a Firebase ID token to `/api/gemini/generate`. The server validates the identity token before forwarding approved content to Gemini. The Gemini API key remains server-side in `GEMINI_API_KEY` or numbered key variables.

The proxy validates request shape and content size, limits per-user and global usage, supports model selection, and returns safe errors. When App Check enforcement is enabled, requests also need a valid `X-Firebase-AppCheck` token.

Local table parsing remains available when Gemini is unavailable or the user declines optional processing.
