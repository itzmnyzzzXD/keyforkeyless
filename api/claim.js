import { createDailyKey, isValidDeviceId, verifyClaimToken } from "../lib/key-service.js";
import { handleCors, missingEnvironment, parseJsonBody, sendJson } from "../lib/http.js";

export default function handler(req, res) {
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
  const token = typeof body.token === "string" ? body.token : "";

  if (!isValidDeviceId(deviceId)) {
    return sendJson(res, 400, { error: "A valid installation ID is required" });
  }

  const missing = missingEnvironment("KEY_SECRET");
  if (missing.length) return sendJson(res, 503, { error: "The key service is not configured" });

  if (!verifyClaimToken(process.env.KEY_SECRET, deviceId, token)) {
    return sendJson(res, 403, { error: "This completion link is invalid or expired. Generate a new link and finish the Lockr task." });
  }

  try {
    const daily = createDailyKey(process.env.KEY_SECRET, deviceId);
    return sendJson(res, 200, {
      key: daily.key,
      expiresAt: daily.expiresAt,
      day: daily.day,
      rotation: "00:00 UTC",
    });
  } catch {
    return sendJson(res, 503, { error: "The key service is not configured correctly" });
  }
}
