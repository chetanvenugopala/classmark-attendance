# ERP import boundary

Classmark currently imports attendance from copied ERP text or tables and can optionally read user-selected screenshots with Gemini. Local parsing runs first, and imported values are shown for review before applying them.

Classmark does not directly log in to or configure third-party ERP websites. Direct ERP integration would require a specific portal URL, authentication flow, supported export format, and permission from the portal owner. Credentials should not be placed in source code, issues, or public wiki pages.

For a new ERP connector, define the portal, data fields, login method, rate limits, and whether the connector should read a downloaded export or automate a browser session.
