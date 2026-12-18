import test from "node:test";
import assert from "node:assert/strict";
import {
  createClaimToken,
  createDailyKey,
  isValidDeviceId,
  keyMatches,
  verifyClaimToken,
} from "../lib/key-service.js";

const SECRET = "a".repeat(64);
const DEVICE_ID = "123e4567-e89b-42d3-a456-426614174000";
const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

test("accepts valid installation UUIDs and rejects malformed values", () => {
  assert.equal(isValidDeviceId(DEVICE_ID), true);
  assert.equal(isValidDeviceId("not-a-uuid"), false);
});

test("daily key is stable within a UTC day and rotates at midnight", () => {
  const first = createDailyKey(SECRET, DEVICE_ID, NOW);
  const sameDay = createDailyKey(SECRET, DEVICE_ID, NOW + 60_000);
  const nextDay = createDailyKey(SECRET, DEVICE_ID, NOW + 86_400_000);

  assert.equal(first.key, sameDay.key);
  assert.notEqual(first.key, nextDay.key);
  assert.equal(first.expiresAt, sameDay.expiresAt);
});

test("key verification matches only the correct installation and key", () => {
  const daily = createDailyKey(SECRET, DEVICE_ID, NOW);
  assert.equal(keyMatches(SECRET, DEVICE_ID, daily.key, NOW), true);
  assert.equal(keyMatches(SECRET, DEVICE_ID, "KFK-INVALID-KEY", NOW), false);
  assert.equal(keyMatches(SECRET, "123e4567-e89b-42d3-a456-426614174001", daily.key, NOW), false);
});

test("claim token is installation-bound and expires", () => {
  const token = createClaimToken(SECRET, DEVICE_ID, NOW);
  assert.equal(verifyClaimToken(SECRET, DEVICE_ID, token, NOW + 60_000), true);
  assert.equal(verifyClaimToken(SECRET, "123e4567-e89b-42d3-a456-426614174001", token, NOW), false);
  assert.equal(verifyClaimToken(SECRET, DEVICE_ID, token, NOW + 36 * 60_000), false);
  assert.equal(verifyClaimToken(SECRET, DEVICE_ID, token + "x", NOW), false);
});
