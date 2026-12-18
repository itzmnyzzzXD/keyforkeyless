import { createClaimToken, isValidDeviceId } from "../lib/key-service.js";
import { handleCors, missingEnvironment, parseJsonBody, sendJson } from "../lib/http.js";

const KYS_ENDPOINT = "https://kys.linkvertise.lol/api/v3/links";

export default async function handler(req, res) {
  if (!handleCors(req, res)) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  let body;
  try {
    body = parseJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON body" });
  }

  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim().toLowerCase() : "";
  if (!isValidDeviceId(deviceId)) {
    return sendJson(res, 400, { error: "A valid installation ID is required" });
  }

  const missing = missingEnvironment("KYS_API_KEY", "LOCKR_API_KEY", "KEY_SECRET", "PORTAL_URL");
  if (missing.length) {
    return sendJson(res, 503, { error: "Server setup is incomplete. Missing: " + missing.join(", ") });
  }

  let portal;
  try {
    portal = new URL(process.env.PORTAL_URL);
    if (portal.protocol !== "https:") throw new Error("PORTAL_URL must use HTTPS");
  } catch {
    return sendJson(res, 500, { error: "PORTAL_URL must be a valid HTTPS URL" });
  }

  let claimToken;
  try {
    claimToken = createClaimToken(process.env.KEY_SECRET, deviceId);
  } catch {
    return sendJson(res, 503, { error: "KEY_SECRET is invalid or too short" });
  }

  portal.searchParams.set("deviceId", deviceId);
  portal.searchParams.set("claimToken", claimToken);

  const requestBody = {
    destination_url: portal.toString(),
    monetization: {
      provider: "lockr",
      provider_key: process.env.LOCKR_API_KEY,
    },
    protection: {
      bypass_presets: ["bypass.vip", "bypass.city", "trw-api"],
      detect_userscripts: true,
      detect_unicode_userscripts: true,
      honeypot: true,
      vm: { enabled: true, level: "medium" },
    },
    on_detection: "block",
  };

  let upstream;
  let result;
  try {
    upstream = await fetch(KYS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "c-api-key": process.env.KYS_API_KEY,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(15000),
    });
    result = await upstream.json();
  } catch {
    return sendJson(res, 502, { error: "Could not reach the KYS link service" });
  }

  if (!upstream.ok || result.success !== true || typeof result.link !== "string") {
    const upstreamMessage = result?.error?.message || result?.message;
    return sendJson(res, 502, {
      error: "KYS could not create the protected Lockr link",
      details: typeof upstreamMessage === "string" ? upstreamMessage.slice(0, 240) : "Check the KYS publisher key and Lockr provider key.",
      upstreamStatus: upstream.status,
    });
  }

  return sendJson(res, 201, {
    link: result.link,
    expiresAt: result.expires_at ?? null,
    warnings: Array.isArray(result.warnings) ? result.warnings : [],
  });
}
