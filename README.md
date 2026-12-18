# KeyForKeyless — Lockr-protected daily key portal

A responsive Vercel-hosted portal backed by Vercel serverless functions. The backend creates a fresh RED-SQUARE B.Y.P.A.S.S link using Lockr.so as the monetization provider, then issues a daily installation key only after the visitor returns through the protected destination.

## User flow

1. The hub creates a random UUID installation ID and saves it in its local settings file.
2. The hub opens the GitHub Pages portal with that ID in the URL.
3. The visitor presses **GENERATE KEY THROUGH LOCKR**.
4. The Vercel backend creates a short-lived signed completion token and calls the KYS API (POST /api/v3/links) with provider = lockr.
5. The visitor completes the Lockr task through the protected KYS link. KYS then redirects to the portal with the completion token.
6. The portal sends that token to /api/claim. The backend verifies its signature and age, then returns that installation's daily key.
7. The hub verifies the key using /api/verify. It can cache the key locally, but it must revalidate it with the backend on launch.

KYS API-created links expire after 30 minutes. The portal therefore creates a new protected link for each Generate click; it does not reuse a previous KYS link.

**Installation ID is not a hardware ID.** It is a random identifier saved by the hub. It does not read a serial number, MAC address, or hardware fingerprint. A person who copies the settings file can copy that identifier too.

## Secrets: keep them out of Git

The repository contains .env.example with placeholders only. Copy it to .env on your own computer and enter the real values in .env:

~~~sh
cp .env.example .env
~~~

The .gitignore excludes .env and other local environment files. **Never paste a real API key into index.html, Lua, README, or .env.example.** .env.example is tracked intentionally and must contain placeholders only.

There are three server-side secrets/configuration values:

| Variable | Purpose |
|---|---|
| LOCKR_API_KEY | Your Lockr.so API key. Sent by the backend to KYS as monetization.provider_key. |
| KYS_API_KEY | Your RED-SQUARE / KYS publisher API key. Sent by the backend in the c-api-key header to create protected links. |
| KEY_SECRET | Private 32-byte-or-longer HMAC secret used to sign completion tokens and derive daily keys. |

The remaining settings are public routing configuration:

| Variable | Example |
|---|---|
| PORTAL_URL | https://itzmnyzzzxd.github.io/keyforkeyless/ |
| ALLOWED_ORIGIN | https://itzmnyzzzxd.github.io |

Generate a strong KEY_SECRET locally:

~~~sh
openssl rand -hex 32
~~~

## Production setup (Vercel-hosted website and backend)

The site and its API routes are hosted together on Vercel. The browser calls the same-origin /api routes, while private provider credentials remain in Vercel Environment Variables.

1. The repository is already linked to the Vercel project **keyforkeyless-api**. The website is served at https://keyforkeyless-api.vercel.app/ and the API routes run on the same origin.
2. In the Vercel project, open **Settings → Environment Variables** and add LOCKR_API_KEY, KYS_API_KEY, and KEY_SECRET. The public PORTAL_URL and ALLOWED_ORIGIN settings are already configured for the Vercel domain.
3. Redeploy the project after adding the three private values so the functions receive them.
4. No API_BASE edit is needed: index.html uses the current site origin for its /api calls.
5. In the Lua hub, set KEY_API_BASE to https://keyforkeyless-api.vercel.app so its /api/verify request reaches the backend.

The Vercel runtime reads secrets from its Environment Variables settings. The visitor's browser never receives LOCKR_API_KEY, KYS_API_KEY, or KEY_SECRET.

### Local secret file

For local development, use .env (created from .env.example). Do not commit it. Vercel does not read your laptop's .env automatically; production values must be added separately in Vercel's Environment Variables settings.

## API routes

All routes are implemented as Vercel Node.js functions:

- GET /api/health — status and whether required server settings exist (never returns secret values).
- POST /api/create-link — accepts {"deviceId":"<uuid>"} and returns a new KYS protected link.
- POST /api/claim — accepts {"deviceId":"<uuid>","token":"<signed-completion-token>"} and returns the daily key only when the signed token is valid and not expired.
- POST /api/verify — accepts {"deviceId":"<uuid>","key":"<daily-key>"} and validates the current UTC-day key.

The KYS request uses the supported v3 endpoint and provider value lockr. It includes the protected destination URL, the Lockr API key, and a default medium isolated-VM configuration. The actual destination also contains a short-lived signed claim token. The real API key is read from the backend environment and is never sent to the browser.

## Local tests

Run:

~~~sh
npm test
~~~

The test suite covers installation ID validation, UTC daily key rotation, key verification, and completion-token signature/expiry checks.

## Notes

- Daily keys rotate at 00:00 UTC.
- The same installation ID receives the same key throughout one UTC day.
- The backend is stateless for key issuance; it does not need a database.
- KYS documents that a provider key is not validated when a link is created. A bad Lockr key can still produce a KYS link but will fail when the visitor opens it, so check the Lockr key carefully.
- If an API key is ever exposed, rotate it in the provider dashboard and update the corresponding server-side environment variable.
