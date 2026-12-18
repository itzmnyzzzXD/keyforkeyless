import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;
const DAY_SECONDS = 86_400;
const CLAIM_TTL_SECONDS = 35 * 60;

function assertSecret(secret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("KEY_SECRET must be at least 32 bytes. Generate one with: openssl rand -hex 32");
  }
}

export function isValidDeviceId(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

export function createDailyKey(secret, deviceId, nowMs = Date.now()) {
  assertSecret(secret);
  if (!isValidDeviceId(deviceId)) throw new Error("Invalid installation ID");

  const day = Math.floor(nowMs / DAY_MS);
  const digest = createHmac("sha256", secret)
    .update("keyforkeyless:v1:" + day + ":" + deviceId.toLowerCase())
    .digest();
  const keyHex = digest.subarray(0, 16).toString("hex").toUpperCase();
  const groups = keyHex.match(/.{1,4}/g) || [];

  return {
    key: "KFK-" + groups.join("-"),
    day,
    expiresAt: (day + 1) * DAY_SECONDS,
  };
}

export function createClaimToken(secret, deviceId, nowMs = Date.now()) {
  assertSecret(secret);
  if (!isValidDeviceId(deviceId)) throw new Error("Invalid installation ID");

  const payload = Buffer.from(JSON.stringify({
    version: 1,
    deviceId: deviceId.toLowerCase(),
    issuedAt: Math.floor(nowMs / 1000),
    nonce: randomBytes(16).toString("hex"),
  })).toString("base64url");

  const signature = createHmac("sha256", secret)
    .update("keyforkeyless:claim:v1:" + payload)
    .digest("base64url");

  return payload + "." + signature;
}

export function verifyClaimToken(secret, deviceId, token, nowMs = Date.now()) {
  try {
    assertSecret(secret);
    if (!isValidDeviceId(deviceId) || typeof token !== "string" || token.length > 2048) return false;

    const parts = token.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;

    const expected = createHmac("sha256", secret)
      .update("keyforkeyless:claim:v1:" + parts[0])
      .digest();
    const supplied = Buffer.from(parts[1], "base64url");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;

    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (payload.version !== 1 || payload.deviceId !== deviceId.toLowerCase()) return false;
    if (!Number.isInteger(payload.issuedAt)) return false;

    const nowSeconds = Math.floor(nowMs / 1000);
    const age = nowSeconds - payload.issuedAt;
    return age >= -60 && age <= CLAIM_TTL_SECONDS;
  } catch {
    return false;
  }
}

export function keyMatches(secret, deviceId, suppliedKey, nowMs = Date.now()) {
  if (typeof suppliedKey !== "string") return false;
  const expected = createDailyKey(secret, deviceId, nowMs).key.replace(/[^A-Z0-9]/g, "");
  const supplied = suppliedKey.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (supplied.length !== expected.length) return false;

  const expectedBuffer = Buffer.from(expected, "ascii");
  const suppliedBuffer = Buffer.from(supplied, "ascii");
  return timingSafeEqual(expectedBuffer, suppliedBuffer);
}
