const encoder = new TextEncoder();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

function corsHeaders(origin, allowedOrigin) {
  return {
    "access-control-allow-origin": origin === allowedOrigin ? allowedOrigin : allowedOrigin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}

function normalizeKey(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function dailyKey(secret, deviceId, dayNumber) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const input = `keyforkeyless:v1:${dayNumber}:${deviceId.toLowerCase()}`;
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(input)));
  const hex = Array.from(signature.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `KFK-${hex.match(/.{1,4}/g).join("-")}`;
}

function validDeviceId(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://itzmnyzzzxd.github.io";
    const origin = request.headers.get("Origin");
    const headers = corsHeaders(origin, allowedOrigin);

    if (origin && origin !== allowedOrigin) {
      return json({ error: "Origin not allowed" }, 403, headers);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (!env.KEY_SECRET || env.KEY_SECRET.length < 32) {
      return json({ error: "Licensing service is not configured" }, 503, headers);
    }

    const url = new URL(request.url);
    const dayNumber = Math.floor(Date.now() / 86_400_000);
    const expiresAt = (dayNumber + 1) * 86_400;

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, service: "keyforkeyless", rotation: "00:00 UTC" }, 200, headers);
    }

    if (url.pathname === "/api/key" && request.method === "GET") {
      const deviceId = url.searchParams.get("deviceId") || "";
      if (!validDeviceId(deviceId)) {
        return json({ error: "A valid installation ID is required" }, 400, headers);
      }
      const key = await dailyKey(env.KEY_SECRET, deviceId, dayNumber);
      return json({ key, expiresAt, day: dayNumber, rotation: "00:00 UTC" }, 200, headers);
    }

    if (url.pathname === "/api/verify" && request.method === "POST") {
      let payload;
      try {
        const raw = await request.text();
        if (raw.length > 2048) return json({ valid: false, message: "Request too large" }, 413, headers);
        payload = JSON.parse(raw);
      } catch {
        return json({ valid: false, message: "Invalid JSON body" }, 400, headers);
      }
      const deviceId = payload?.deviceId;
      const suppliedKey = normalizeKey(payload?.key);
      if (!validDeviceId(deviceId) || suppliedKey.length > 80 || suppliedKey.length < 12) {
        return json({ valid: false, message: "Invalid installation ID or key format" }, 400, headers);
      }
      const expectedKey = normalizeKey(await dailyKey(env.KEY_SECRET, deviceId, dayNumber));
      // Compare all characters to avoid an early-exit string comparison.
      let mismatch = suppliedKey.length ^ expectedKey.length;
      const max = Math.max(suppliedKey.length, expectedKey.length);
      for (let index = 0; index < max; index += 1) {
        mismatch |= (suppliedKey.charCodeAt(index) || 0) ^ (expectedKey.charCodeAt(index) || 0);
      }
      const valid = mismatch === 0;
      return json({ valid, expiresAt, day: dayNumber, message: valid ? "Key accepted" : "Key is invalid or expired" }, valid ? 200 : 401, headers);
    }

    return json({ error: "Not found" }, 404, headers);
  },
};
