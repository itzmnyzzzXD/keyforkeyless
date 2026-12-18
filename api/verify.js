import { createDailyKey, isValidDeviceId, keyMatches } from "../lib/key-service.js";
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
    return sendJson(res, 400, { valid: false, message: "Invalid JSON body" });
  }

  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim().toLowerCase() : "";
  const key = typeof body.key === "string" ? body.key : "";

  if (!isValidDeviceId(deviceId) || key.length < 12 || key.length > 80) {
    return sendJson(res, 400, { valid: false, message: "Invalid installation ID or key format" });
  }

  const missing = missingEnvironment("KEY_SECRET");
  if (missing.length) return sendJson(res, 503, { valid: false, message: "Licensing service is not configured" });

  try {
    const daily = createDailyKey(process.env.KEY_SECRET, deviceId);
    const valid = keyMatches(process.env.KEY_SECRET, deviceId, key);
    return sendJson(res, valid ? 200 : 401, {
      valid,
      expiresAt: daily.expiresAt,
      day: daily.day,
      message: valid ? "Key accepted" : "Key is invalid or expired",
    });
  } catch {
    return sendJson(res, 503, { valid: false, message: "Licensing service is not configured correctly" });
  }
}
