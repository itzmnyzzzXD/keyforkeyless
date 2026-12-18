# KeyForKeyless — Daily installation key service

This repository contains the responsive GitHub Pages key portal and Cloudflare Worker licensing API. The updated Lua hub is supplied as a separate downloadable file.

## How it works

1. The hub creates a random UUID installation ID and stores it in `GameKeylessHub_Settings.json` using the executor's file functions.
2. **COPY KEY PAGE LINK** copies the GitHub Pages URL with that installation ID in the query string.
3. The page calls the Worker to display that installation's daily key.
4. The hub sends the entered key and its installation ID to `/api/verify`. The Worker validates it using a server-side HMAC secret.
5. A successful key is cached locally. The hub revalidates it with the server on every launch, so a saved key stops working at the next UTC day boundary.
6. The Rscripts API key is saved in the same local settings file, so it does not need to be entered each session.

The ID is a random installation identifier, **not a real hardware ID**. No serial number, MAC address, or device fingerprint is collected. A person who deliberately copies both the settings file and installation ID can clone that installation identity; client-side code cannot provide hardware attestation.

## 1. Deploy the licensing API (Cloudflare Workers)

A static GitHub Pages site cannot safely keep a signing secret. Deploy `worker.js` as a Cloudflare Worker and keep the HMAC secret in Worker Secrets.

1. Install Wrangler and authenticate with Cloudflare:
   ```sh
   npm install -g wrangler
   wrangler login
   ```
2. From this repository folder, create a strong random secret (at least 32 characters) and store it in the Worker secret store:
   ```sh
   openssl rand -hex 32 | wrangler secret put KEY_SECRET
   ```
3. Deploy:
   ```sh
   wrangler deploy
   ```
4. Copy the deployed Worker URL, for example `https://keyforkeyless-api.YOUR-SUBDOMAIN.workers.dev`.
5. Replace `https://YOUR-WORKER.workers.dev` in `index.html` (`API_BASE`) and in the Lua script (`KEY_API_BASE`) with that URL.
6. Keep `KEY_SECRET` private. Never put it in HTML, Lua, or a GitHub repository file.

The service derives a unique 128-bit HMAC-based key from the installation UUID and UTC day number. The key changes at 00:00 UTC. The backend does not need a database because a key can be deterministically regenerated and validated from the protected secret.

## 2. Enable GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. The included workflow publishes `index.html` on every push to `main`.
4. The page URL is `https://itzmnyzzXD.github.io/keyforkeyless/` (GitHub Pages URLs are case-insensitive for the username).

## 3. Use the updated Lua hub

1. In the downloaded `game_keyless_hub.lua`, set `KEY_API_BASE` to your deployed Worker URL.
2. Run the script in an executor that supports HTTP requests, `loadstring`, and the usual file functions (`readfile`, `writefile`, `isfile`).
3. On first launch, press **COPY KEY PAGE LINK**, open the copied link in a browser, copy the displayed daily key, return to the hub, paste it, and press **VERIFY & CONTINUE**.
4. Use **API** in the hub header to enter your Rscripts API key once. It is saved in the executor's local settings file.

If the executor does not support file storage, the generated installation ID and key cache cannot persist between sessions. An executor with `request()` support is required for the POST verification request.

## API

- `GET /api/health` — service status.
- `GET /api/key?deviceId=<uuid>` — return the current key and UTC expiry for an installation ID.
- `POST /api/verify` with `{"deviceId":"<uuid>","key":"<key>" }` — validate the current key.

The Worker allows browser requests from `https://itzmnyzzzxd.github.io`. Executor HTTP requests without an Origin header are also supported.
