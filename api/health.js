import { handleCors, sendJson } from "../lib/http.js";

export default function handler(req, res) {
  if (!handleCors(req, res)) return;
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET, OPTIONS");
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  const configured = Boolean(
    process.env.KYS_API_KEY &&
    process.env.LOCKR_API_KEY &&
    process.env.KEY_SECRET &&
    process.env.PORTAL_URL
  );

  return sendJson(res, configured ? 200 : 503, {
    ok: configured,
    service: "keyforkeyless",
    provider: "lockr",
    keyRotation: "00:00 UTC",
    message: configured ? "Licensing API is configured" : "Server environment variables are incomplete",
  });
}
