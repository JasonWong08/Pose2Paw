// tests/robot-profiles.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ROBOT_PROFILES,
  clampToProfile,
  gaitValues,
  jointPairs,
  encodeCommand,
  profileIdFromReply,
} from "../app/robot-profiles.js";

const Q = ROBOT_PROFILES.quaddle;

/** Decode the way the firmware does (reaction.h:1078-1081): int8 pairs between 'I' and '~'. */
export function decodeI(command) {
  const bytes = JSON.parse(command.slice("bytes:".length));
  assert.equal(bytes[0], "I".charCodeAt(0));
  assert.equal(bytes[bytes.length - 1], 126);
  return bytes.slice(1, -1).map((b) => (b > 127 ? b - 256 : b));
}

test("every profile is self-consistent", () => {
  for (const p of Object.values(ROBOT_PROFILES)) {
    const n = p.jointIds.length;
    assert.equal(ROBOT_PROFILES[p.id], p, `${p.id}: id matches key`);
    assert.equal(p.neutral.length, n, `${p.id}: neutral length`);
    if (p.limits) assert.equal(p.limits.length, n, `${p.id}: limits length`);
    assert.equal(p.gaitJoints.length, 4, `${p.id}: 4 gait joints`);
    for (const id of p.gaitJoints) assert.ok(p.jointIds.includes(id), `${p.id}: gait joint ${id} in jointIds`);
    assert.ok(p.models.length > 0, `${p.id}: models`);
    // Keep in step with POSE_CONTROLLERS in app/index.html.
    assert.ok(["stretch"].includes(p.poseMapping), `${p.id}: poseMapping`);
    if (p.poseMapping === "imitation") assert.ok(p.imitation, `${p.id}: imitation constants`);
    assert.equal(typeof p.bodyFollow, "boolean", `${p.id}: bodyFollow`);
    assert.deepEqual(clampToProfile(p, p.neutral), p.neutral, `${p.id}: neutral within limits`);
  }
});

test("Quaddle neutral round-trips in today's wire format", () => {
  const pairs = decodeI(encodeCommand("I", jointPairs(Q, gaitValues(Q, [0, 0, 0, 0]))));
  assert.deepEqual(pairs, [2, 5, 3, 5, 4, 25, 5, 25]);
});

test("Quaddle gait deltas add to the base, joint for joint", () => {
  assert.deepEqual(gaitValues(Q, [10, -10, 5, -5]), [15, -5, 30, 20]);
});

test("Quaddle negative angle round-trips as the firmware reads it", () => {
  const pairs = decodeI(encodeCommand("I", jointPairs(Q, gaitValues(Q, [10, -10, 5, -5]))));
  assert.deepEqual(pairs, [2, 15, 3, -5, 4, 30, 5, 20]);
});

test("clamp with no limits is int8", () => {
  assert.deepEqual(clampToProfile(Q, [200, -200, 0, 0]), [125, -125, 0, 0]);
});

test("encodeCommand: lowercase stays ASCII", () => {
  assert.equal(encodeCommand("z", ["1"]), "z1");
  assert.equal(encodeCommand("?", []), "?");
});

test("profileIdFromReply reads the ? reply", () => {
  assert.equal(profileIdFromReply("Quaddle\r\nS3_261212\r\n"), "quaddle");
  assert.equal(profileIdFromReply("Nybble\nN_260806\n"), null);
  assert.equal(profileIdFromReply(""), null);
});

test("profileIdFromReply ignores a line that has not ended yet", () => {
  // A reply can arrive in chunks: "Quaddle" before its newline may be the start of a longer MODEL.
  assert.equal(profileIdFromReply("Quaddle"), null);
  assert.equal(profileIdFromReply("noise\r\nQuaddle"), null);
  assert.equal(profileIdFromReply("Quaddle\r"), "quaddle");
});
