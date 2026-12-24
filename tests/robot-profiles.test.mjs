// tests/robot-profiles.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ROBOT_PROFILES,
  clampToProfile,
  gaitValues,
  jointPairs,
  encodeCommand,
  splitIFrame,
  profileIdFromReply,
  neckAngles,
  shoulderAngle,
  elbowAngle,
  spineAngle,
  imitationValues,
  fallbackMode,
  TRACK_MODES,
  deadbandUpdate,
  changedEnough,
  flipLikeOriginal,
  sitUpFrames,
  headFollowAngles,
  thumbSpreadDeg,
  tailFromThumb,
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
    assert.ok(p.modes.length > 0, `${p.id}: modes`);
    for (const m of p.modes) assert.ok(TRACK_MODES.includes(m), `${p.id}: mode ${m}`);
    if (p.modes.includes("upper")) {
      assert.ok(p.imitation, `${p.id}: imitation constants`);
      // imitationValues() and the neutral seed in updateImitationPoseControl() use this order.
      assert.deepEqual(p.jointIds, [0, 1, 8, 9, 10, 11, 12, 13, 14, 15], `${p.id}: imitation joint order`);
    }
    assert.ok(p.standCmd && typeof p.standCmd.token === "string", `${p.id}: standCmd`);
    assert.equal(p.gaitSigns.length, 4, `${p.id}: 4 gait signs`);
    for (const s of p.gaitSigns) assert.ok(s === 1 || s === -1, `${p.id}: gait sign ±1`);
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
  assert.equal(profileIdFromReply("Bittle\nB_260806\n"), null); // no Bittle profile yet
  assert.equal(profileIdFromReply(""), null);
});

test("profileIdFromReply ignores a line that has not ended yet", () => {
  // A reply can arrive in chunks: "Quaddle" before its newline may be the start of a longer MODEL.
  assert.equal(profileIdFromReply("Quaddle"), null);
  assert.equal(profileIdFromReply("noise\r\nQuaddle"), null);
  assert.equal(profileIdFromReply("Quaddle\r"), "quaddle");
});

const P = (x, y) => [x, y, 0];
const NQ = ROBOT_PROFILES.nybbleQ;
// Pose A: square shoulders, arms straight down, nose 1 unit above shoulder mid (camera pixels, y down).
const A = {
  ls: P(1, 0), rs: P(-1, 0), lh: P(1, 3), rh: P(-1, 3),
  le: P(1, 1.5), re: P(-1, 1.5), lw: P(1, 3), rw: P(-1, 3), nose: P(0, -1),
};
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("neck: upright head gives pan 0, tilt -30", () => {
  const n = neckAngles(A.ls, A.rs, A.nose);
  near(n.neckH, 0);
  near(n.neckV, -30);
});

test("neck: nose toward the left shoulder gives positive pan", () => {
  near(neckAngles(A.ls, A.rs, P(0.5, -1)).neckH, 26.56505117707799);
});

test("shoulder: arm down = 60, arm horizontal = -30", () => {
  near(shoulderAngle(A.ls, A.lh, A.le), 60);
  near(shoulderAngle(A.ls, A.lh, P(2.5, 0)), -30);
});

test("elbow: straight arm = 105", () => {
  near(elbowAngle(A.ls, A.le, A.lw), 105);
});

test("spine: level shoulders = 0; right shoulder raised 24° = +6", () => {
  near(spineAngle(A.ls, A.rs, A.lh, A.rh), 0);
  near(spineAngle(A.ls, P(-1, -0.890457), A.lh, A.rh), 6, 1e-3);
});

test("Nybble Q pose A round-trips through encodeCommand as the firmware reads it", () => {
  const n = neckAngles(A.ls, A.rs, A.nose);
  const ang = {
    neckH: n.neckH,
    neckV: n.neckV,
    shoulderL: shoulderAngle(A.ls, A.lh, A.le),
    shoulderR: shoulderAngle(A.rs, A.rh, A.re),
    elbowL: elbowAngle(A.ls, A.le, A.lw),
    elbowR: elbowAngle(A.rs, A.re, A.rw),
    spine: spineAngle(A.ls, A.rs, A.lh, A.rh),
  };
  const values = clampToProfile(NQ, imitationValues(NQ, ang));
  // Knees 105 clamp to Nybble Q's 80; head tilt -45 + -30 = -75 (at its limit).
  assert.deepEqual(decodeI(encodeCommand("I", jointPairs(NQ, values))),
    [0, 0, 1, -75, 8, 60, 9, 60, 10, -45, 11, -45, 12, 80, 13, 80, 14, -30, 15, -30]);
});

test("Nybble Q handedness: the person's left arm drives the robot's left shoulder (j8)", () => {
  // Unmirrored camera, person facing it: their left shoulder is at larger image x (A.ls).
  // Unlike OpenCat-Imitation, which flips the frame first, the app maps same-side to same-side.
  assert.equal(shoulderAngle(A.ls, A.lh, P(2.5, 0)), -30); // left arm raised sideways
  const ang = {
    neckH: 0, neckV: 0, elbowL: 0, elbowR: 0, spine: 0,
    shoulderL: shoulderAngle(A.ls, A.lh, P(2.5, 0)),
    shoulderR: shoulderAngle(A.rs, A.rh, A.re),
  };
  const v = imitationValues(NQ, ang);
  assert.equal(Math.round(v[NQ.jointIds.indexOf(8)]), -30);
  assert.equal(Math.round(v[NQ.jointIds.indexOf(9)]), 60);
});

test("imitation math stays finite on degenerate landmarks", () => {
  const same = P(0, 0);
  const n = neckAngles(same, same, same);
  for (const x of [n.neckH, n.neckV, shoulderAngle(same, same, same), elbowAngle(same, same, same),
    spineAngle(same, same, same, same)]) assert.ok(Number.isFinite(x), String(x));
  assert.ok(Number.isFinite(neckAngles(A.ls, A.rs, P(0, 0)).neckV)); // nose on the shoulder line
});

test("Nybble Q spine twist moves the back legs in opposite directions", () => {
  const zero = { neckH: 0, neckV: 0, shoulderL: 0, shoulderR: 0, elbowL: 0, elbowR: 0 };
  // order: [0,1,8,9,10,11,12,13,14,15]
  assert.deepEqual(clampToProfile(NQ, imitationValues(NQ, { ...zero, spine: 6 })),
    [0, -45, 0, 0, -39, -51, 0, 0, -33, -27]);
});

test("Nybble Q clamp respects int8 where the firmware limit is wider", () => {
  assert.deepEqual(clampToProfile(NQ, [0, 0, -200, -200, 200, 200, 0, 0, 0, 0]),
    [0, 0, -125, -125, 125, 125, 0, 0, 0, 0]);
});

test("Nybble Q finger deltas move the four shoulders from balance; knees and head hold", () => {
  // [L-index, R-index, R-middle, L-middle] → shoulders 8, 9, 10, 11
  assert.deepEqual(gaitValues(NQ, [10, -10, 5, -5]), [0, 0, 40, 20, -25, -35, 30, 30, -30, -30]);
});

test("gaitSigns flips one leg's swing", () => {
  const flipped = { ...NQ, gaitSigns: [1, 1, -1, 1] };
  assert.deepEqual(gaitValues(flipped, [10, -10, 5, -5]), [0, 0, 40, 20, -35, -35, 30, 30, -30, -30]);
});

test("profileIdFromReply finds Nybble Q", () => {
  assert.equal(profileIdFromReply("noise\r\nNybble Q\r\nB01_261206\r\n"), "nybbleQ");
});

const bytesOf = (command) => new Uint8Array(JSON.parse(command.slice("bytes:".length)));
const asCommand = (bytes) => "bytes:" + JSON.stringify(Array.from(bytes));

test("Nybble Q turns gyro balance off on connect (gb sets it; it is not a toggle)", () => {
  assert.deepEqual(NQ.initCmds.map((c) => encodeCommand(c.token, c.params)), ["gb"]);
});

test("splitIFrame: a 22-byte Nybble Q frame becomes frames of at most 20 bytes, every joint kept", () => {
  const command = encodeCommand("I", jointPairs(NQ, [10, -20, 60, 60, -45, -45, 80, 80, -30, -125]));
  const whole = bytesOf(command);
  assert.equal(whole.length, 22);
  const frames = splitIFrame(whole, 20);
  assert.equal(frames.length, 2);
  for (const f of frames) assert.ok(f.length <= 20, `frame is ${f.length} bytes`);
  assert.deepEqual(frames.flatMap((f) => decodeI(asCommand(f))), decodeI(command));
});

test("splitIFrame leaves short frames and text commands alone", () => {
  const quaddle = bytesOf(encodeCommand("I", jointPairs(Q, gaitValues(Q, [0, 0, 0, 0]))));
  assert.deepEqual(splitIFrame(quaddle, 20), [quaddle]);
  const text = new TextEncoder().encode("gb\n");
  assert.deepEqual(splitIFrame(text, 20), [text]);
});

const NC = ROBOT_PROFILES.nybble;

test("Nybble pose A round-trips through encodeCommand as the firmware reads it", () => {
  const n = neckAngles(A.ls, A.rs, A.nose);
  const ang = {
    neckH: n.neckH,
    neckV: n.neckV,
    shoulderL: shoulderAngle(A.ls, A.lh, A.le),
    shoulderR: shoulderAngle(A.rs, A.rh, A.re),
    elbowL: elbowAngle(A.ls, A.le, A.lw),
    elbowR: elbowAngle(A.rs, A.re, A.rw),
    spine: spineAngle(A.ls, A.rs, A.lh, A.rh),
  };
  const values = clampToProfile(NC, imitationValues(NC, ang));
  // Knees 105 fit classic Nybble's -60..120 (Nybble Q clamps them to 80).
  assert.deepEqual(decodeI(encodeCommand("I", jointPairs(NC, values))),
    [0, 0, 1, -75, 8, 60, 9, 60, 10, -45, 11, -45, 12, 105, 13, 105, 14, -30, 15, -30]);
});

test("Nybble clamps to its own firmware limits", () => {
  assert.deepEqual(clampToProfile(NC, [0, 90, -200, -200, 200, 200, 200, 200, -200, -200]),
    [0, 45, -100, -100, 100, 100, 120, 120, -120, -120]);
});

test("Nybble finger deltas move the four shoulders from balance; knees and head hold", () => {
  assert.deepEqual(gaitValues(NC, [10, -10, 5, -5]), [0, 0, 40, 20, -25, -35, 30, 30, -30, -30]);
});

test("Quaddle keeps its modes; the Nybble family has Finger only (Upper Body hidden)", () => {
  assert.deepEqual(Q.modes, ["elbow", "finger", "eye"]);
  assert.deepEqual(NQ.modes, ["finger"]);
  assert.deepEqual(NC.modes, ["finger"]);
});

test("fallbackMode keeps an allowed mode and swaps the pose modes", () => {
  assert.equal(fallbackMode(NQ, "finger"), "finger");
  assert.equal(fallbackMode(NQ, "elbow"), "finger");
  assert.equal(fallbackMode(NQ, "upper"), "finger");
  assert.equal(fallbackMode(NQ, "eye"), "finger");
  assert.equal(fallbackMode(Q, "upper"), "elbow");
  assert.equal(fallbackMode(Q, "eye"), "eye");
});

test("profileIdFromReply tells Nybble from Nybble Q", () => {
  assert.equal(profileIdFromReply("noise\r\nNybble\r\nN_260806\r\n"), "nybble");
  assert.equal(profileIdFromReply("Nybble Q\r\n"), "nybbleQ");
});

test("Stand sends the firmware's up skill", () => {
  for (const p of Object.values(ROBOT_PROFILES)) {
    assert.equal(encodeCommand(p.standCmd.token, p.standCmd.params), "kup", p.id);
  }
});

// ——— Upper Body: the rest of OpenCat-Imitation (control.py, imitation.py) ———
const PREPARE_NYBBLE = [ // control.py:61-68
  -5, 0, 0, 1,
  0, 0, 0,
  -30, -80, -45, 0, -3, -3, 3, 3, 60, 60, -60, -60, -45, -45, 45, 45, 8, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 30, 30, -30, -30, 30, 30, -30, -30, 8, 0, 0, 0,
  10, -20, 75, 0, -5, -5, 20, 20, 30, 30, -90, -90, 60, 60, -35, -35, 8, 0, 0, 0,
  10, -20, 80, 0, -5, -5, 20, 20, 42, 42, -90, -90, 78, 78, -35, -35, 8, 0, 0, 0,
  0, -54, 100, 0, -5, -5, 20, 20, -47, -47, -45, -45, 78, 78, -30, -30, 8, 0, 0, 0,
];

test("Upper Body prepare skill goes out as the original's K bytes", () => {
  for (const p of [NQ, NC]) {
    const cmd = encodeCommand("K", p.imitation.prepare);
    const bytes = JSON.parse(cmd.slice("bytes:".length));
    assert.equal(bytes[0], "K".charCodeAt(0));
    assert.equal(bytes[bytes.length - 1], 126);
    assert.deepEqual(bytes.slice(1, -1).map((b) => (b > 127 ? b - 256 : b)), PREPARE_NYBBLE, p.id);
  }
});

test("Upper Body seed reproduces prepare's last frame on the profile joints", () => {
  const last = PREPARE_NYBBLE.slice(-20, -4); // 16 joints of frame 5
  for (const p of [NQ, NC]) {
    assert.deepEqual(imitationValues(p, p.imitation.seed), p.jointIds.map((id) => last[id]), p.id);
  }
});

test("deadbandUpdate keeps the old angle for changes of 2° or less", () => {
  assert.equal(deadbandUpdate(10, 12, 2), 10);
  assert.equal(deadbandUpdate(10, 8, 2), 10);
  assert.equal(deadbandUpdate(10, 12.5, 2), 12.5);
});

test("changedEnough is the L2 norm of the change over the threshold", () => {
  assert.equal(changedEnough(null, [0, 0], 3), true);
  assert.equal(changedEnough([0, 0], [2, 2], 3), false); // 2.83
  assert.equal(changedEnough([0, 0], [3, 1], 3), true); // 3.16
});

test("flipLikeOriginal mirrors x and swaps left/right labels, nose stays", () => {
  const pts = Array.from({ length: 33 }, (_, i) => ({ x: i, y: 100 + i, z: 200 + i, vis: 1 }));
  const f = flipLikeOriginal(pts);
  assert.deepEqual(f[0], { x: -0, y: 100, z: 200, vis: 1 });
  assert.deepEqual(f[11], { x: -12, y: 112, z: 212, vis: 1 }); // left shoulder ← right shoulder
  assert.deepEqual(f[12], { x: -11, y: 111, z: 211, vis: 1 });
  assert.deepEqual(f[2], { x: -5, y: 105, z: 205, vis: 1 }); // left eye ← right eye
  assert.equal(f.length, 33);
});

test("sitUpFrames: prepare's 5 poses as I pairs on head, tail and legs; frames fit the BLE writer", () => {
  for (const p of [NQ, NC]) {
    const frames = sitUpFrames(p);
    assert.equal(frames.length, 5, p.id);
    for (let f = 0; f < 5; f++) {
      const pose = PREPARE_NYBBLE.slice(7 + f * 20, 7 + f * 20 + 16);
      const ids = [0, 1, 2, 8, 9, 10, 11, 12, 13, 14, 15];
      assert.deepEqual(frames[f], ids.flatMap((id) => [id, pose[id]]), `${p.id} frame ${f}`);
      // Round trip through the real encoder and the BLE splitter: every pair arrives.
      const bytes = Array.from(JSON.parse(encodeCommand("I", frames[f]).slice(6)));
      const parts = splitIFrame(Uint8Array.from(bytes), 20);
      const pairs = parts.flatMap((part) => Array.from(part.slice(1, -1)).map((b) => (b > 127 ? b - 256 : b)));
      assert.deepEqual(pairs, frames[f]);
    }
  }
});

// ——— Finger mode head follow (Nybble Q) ———
const HC = NQ.fingerHead;
const lEar = { x: 100, y: 200 }, rEar = { x: 200, y: 200 }; // earDist 100, mid (150, 200)

test("headFollowAngles: centered at baseline → 0, 0", () => {
  const h = headFollowAngles(HC, { x: 150, y: 230 }, lEar, rEar, 0.3);
  assert.ok(Math.abs(h.pan) < 1e-9 && Math.abs(h.tilt) < 1e-9);
  assert.ok(Math.abs(h.rawTilt - 0.3) < 1e-9);
});

test("headFollowAngles: nose on an ear → ±panGain", () => {
  assert.equal(headFollowAngles(HC, { x: 100, y: 200 }, lEar, rEar).pan, -HC.panSign * HC.panGain);
  assert.equal(headFollowAngles(HC, { x: 200, y: 200 }, lEar, rEar).pan, HC.panSign * HC.panGain);
});

test("headFollowAngles: nose 0.1 × earDist below baseline → tiltSign × tiltGain / 10", () => {
  const h = headFollowAngles(HC, { x: 150, y: 240 }, lEar, rEar, 0.3);
  assert.ok(Math.abs(h.tilt - (HC.tiltSign * HC.tiltGain) / 10) < 1e-9);
});

test("headFollowAngles: missing point or zero ear distance → null", () => {
  assert.equal(headFollowAngles(HC, null, lEar, rEar), null);
  assert.equal(headFollowAngles(HC, { x: 1, y: 1 }, lEar, null), null);
  assert.equal(headFollowAngles(HC, { x: 1, y: 1 }, lEar, lEar), null);
});

test("finger I command carries head pan/tilt on joints 0 and 1 (round trip through the encoder)", () => {
  const values = gaitValues(NQ, [10, -10, 5, -5]);
  values[0] = 25;
  values[1] = -12;
  const pairs = decodeI(encodeCommand("I", jointPairs(NQ, clampToProfile(NQ, values))));
  assert.deepEqual(pairs.slice(0, 4), [0, 25, 1, -12]);
  assert.deepEqual(pairs.slice(4), [8, 40, 9, 20, 10, -25, 11, -35, 12, 30, 13, 30, 14, -30, 15, -30]);
});

test("headFollowAngles: ear line tilted 20° (head toward a shoulder) adds rollGain × 20° of pan", () => {
  const a = (20 * Math.PI) / 180;
  const l = { x: 150 - 50 * Math.cos(a), y: 200 - 50 * Math.sin(a) };
  const r = { x: 150 + 50 * Math.cos(a), y: 200 + 50 * Math.sin(a) };
  // nose on the perpendicular through the ear midpoint: no turn, only the tilt
  const nose = { x: 150 - 30 * Math.sin(a), y: 200 + 30 * Math.cos(a) };
  const h = headFollowAngles(HC, nose, l, r, 0.3, 0);
  assert.ok(Math.abs(h.rawRoll - 20) < 1e-9, `rawRoll ${h.rawRoll}`);
  assert.ok(Math.abs(h.pan - HC.panSign * HC.rollGain * 20) < 1e-6, `pan ${h.pan}`);
  // same ear line, with the READY baseline at 20° → no pan
  assert.ok(Math.abs(headFollowAngles(HC, nose, l, r, 0.3, 20).pan) < 1e-6);
  // ear labels swapped → same roll (measured left-to-right on the image)
  assert.ok(Math.abs(headFollowAngles(HC, nose, r, l, 0.3, 0).rawRoll - 20) < 1e-9);
});

// ——— Finger mode tail (left thumb, Nybble Q) ———
const TC = NQ.fingerTail;
const handPts = (thumbTip) => {
  const p = [];
  p[0] = { x: 0, y: 0 }; // wrist
  p[2] = { x: 10, y: 0 }; // thumb MCP
  p[4] = thumbTip;
  p[5] = { x: 0, y: -10 }; // index MCP: index base points up (−y)
  return p;
};

test("thumbSpreadDeg: angle between thumb (2→4) and index base (0→5)", () => {
  assert.ok(Math.abs(thumbSpreadDeg(handPts({ x: 10, y: -10 })) - 0) < 1e-9); // thumb parallel to index
  assert.ok(Math.abs(thumbSpreadDeg(handPts({ x: 20, y: 0 })) - 90) < 1e-9); // thumb straight out
  assert.equal(thumbSpreadDeg(handPts(null)), null);
  assert.equal(thumbSpreadDeg(null), null);
});

test("thumbSpreadDeg uses z when given (3D world landmarks)", () => {
  const p = handPts({ x: 10, y: 0, z: 10 }); // thumb points straight out of the image plane
  for (const i of [0, 2, 5]) p[i].z = 0;
  assert.ok(Math.abs(thumbSpreadDeg(p) - 90) < 1e-9);
});

test("tailFromThumb: inside the deadzone → 0; beyond it, gain; clamp to ±range", () => {
  assert.equal(tailFromThumb(TC, 40, 40), 0);
  assert.equal(tailFromThumb(TC, 40 + TC.deadzone, 40), 0);
  assert.equal(tailFromThumb(TC, 50 + TC.deadzone, 40), TC.tailSign * TC.gain * 10);
  assert.equal(tailFromThumb(TC, 30 - TC.deadzone, 40), -TC.tailSign * TC.gain * 10);
  assert.equal(tailFromThumb(TC, 140, 40), TC.tailSign * TC.range);
  assert.equal(tailFromThumb(TC, -100, 40), -TC.tailSign * TC.range);
});

test("finger I command carries the tail as an extra 2, angle pair (round trip through the encoder)", () => {
  const values = clampToProfile(NQ, gaitValues(NQ, [10, -10, 5, -5]));
  const pairs = decodeI(encodeCommand("I", jointPairs(NQ, values, [[TC.joint, 33]])));
  assert.deepEqual(pairs.slice(-2), [2, 33]);
  assert.deepEqual(pairs.slice(0, -2), jointPairs(NQ, values));
});

import { profileFromBanner } from "../app/robot-profiles.js";
test("profileFromBanner: BLE connect banner names the model (longest match wins)", () => {
  assert.equal(profileFromBanner("Petoi Nybble Qpg"), "nybbleQ"); // banner + "p" + rest's "g", seen live
  assert.equal(profileFromBanner("Petoi Nybble Qp"), "nybbleQ");
  assert.equal(profileFromBanner("junk\r\nPetoi Quaddlep"), "quaddle");
  assert.equal(profileFromBanner("Petoi Nybblep"), "nybble");
  assert.equal(profileFromBanner("hello"), null);
  assert.equal(profileFromBanner("Petoi "), null);
});
