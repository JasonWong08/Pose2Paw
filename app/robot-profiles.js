// app/robot-profiles.js
// Robot data + pose math. Pure: no DOM. Tested by tests/robot-profiles.test.mjs.
// To add a robot: add an entry here (schema in the README, "Adding a robot").

/** Tracking modes. elbow = Elbow & Knee (stretch), upper = Upper Body (OpenCat-Imitation),
 *  finger = Finger, eye = Body Follow. Keep in step with POSE_CONTROLLERS in app/index.html. */
export const TRACK_MODES = ["elbow", "upper", "finger", "eye"];

export const ROBOT_PROFILES = {
  quaddle: {
    id: "quaddle",
    label: "Quaddle",
    models: ["Quaddle"],
    jointIds: [2, 3, 4, 5], // L-Elbow, R-Elbow, R-Knee, L-Knee
    neutral: [5, 5, 25, 25],
    limits: null,
    gaitJoints: [2, 3, 4, 5],
    gaitSigns: [1, 1, 1, 1],
    modes: ["elbow", "finger", "eye"],
    standCmd: { token: "k", params: ["up"], label: "kup" }, // standing pose; kup on Quaddle firmware: unverified
    imitation: null,
    initCmds: [
      { token: "z", params: ["1"], label: "z1" },
      { token: "g", params: ["b"], label: "gb" },
    ],
  },
  nybbleQ: {
    id: "nybbleQ",
    label: "Nybble Q",
    models: ["Nybble Q"],
    // OpenCatEsp32-Quadruped-Robot, NYBBLE build.
    jointIds: [0, 1, 8, 9, 10, 11, 12, 13, 14, 15],
    neutral: [0, 0, 30, 30, -30, -30, 30, 30, -30, -30], // balance, InstinctNybbleESP.h
    limits: [ // angleLimit[], src/OpenCat.h Nybble branch
      [-120, 120], [-75, 35], [-200, 80], [-200, 80], [-80, 200],
      [-80, 200], [-80, 80], [-80, 80], [-80, 80], [-80, 80],
    ],
    // finger: L-index → LF shoulder, R-index → RF, R-middle → RB, L-middle → LB. Knees hold.
    gaitJoints: [8, 9, 10, 11],
    gaitSigns: [1, 1, 1, 1], // flip one to -1 if that leg swings the wrong way (unverified on hardware)
    modes: ["upper", "finger"], // Upper Body = OpenCat-Imitation; no Elbow & Knee, no Body Follow
    standCmd: { token: "k", params: ["up"], label: "kup" }, // standing pose (Instinct*.h `up`)
    imitation: { headTiltOffset: -45, backShoulder: -45, backKneeBase: -30, backKneeSpineDiv: 2 }, // control.py, Nybble
    // gb turns the IMU reactions off (pushed → wkF/bkF, knocked → knock); a bare g would toggle.
    // No z: it toggles random mind, which is off by default.
    initCmds: [{ token: "g", params: ["b"], label: "gb" }],
  },
  nybble: {
    id: "nybble",
    label: "Nybble",
    models: ["Nybble"],
    // OpenCat-Quadruped-Robot (NyBoard), NYBBLE build. Same joints and balance as Nybble Q.
    jointIds: [0, 1, 8, 9, 10, 11, 12, 13, 14, 15],
    neutral: [0, 0, 30, 30, -30, -30, 30, 30, -30, -30], // balance, InstinctNybble.h
    limits: [ // angleLimit[], src/OpenCat.h Nybble branch
      [-120, 120], [-80, 45], [-100, 80], [-100, 80], [-80, 100],
      [-80, 100], [-60, 120], [-60, 120], [-120, 60], [-120, 60],
    ],
    // finger: L-index → LF shoulder, R-index → RF, R-middle → RB, L-middle → LB. Knees hold.
    gaitJoints: [8, 9, 10, 11],
    gaitSigns: [1, 1, 1, 1], // flip one to -1 if that leg swings the wrong way (unverified on hardware)
    modes: ["upper", "finger"], // Upper Body = OpenCat-Imitation; no Elbow & Knee, no Body Follow
    standCmd: { token: "k", params: ["up"], label: "kup" }, // standing pose (Instinct*.h `up`)
    imitation: { headTiltOffset: -45, backShoulder: -45, backKneeBase: -30, backKneeSpineDiv: 2 }, // control.py, Nybble
    initCmds: [], // g, G and z are toggles on this firmware: send nothing
  },
};

/** Clamp to the profile's limits and to ±125 (inside int8 for binary `I`), then round. */
export function clampToProfile(profile, values) {
  return values.map((v, i) => {
    const [lo, hi] = profile.limits ? profile.limits[i] : [-125, 125];
    return Math.round(Math.max(lo, -125, Math.min(hi, 125, v)));
  });
}

/** The mode to use on this profile: the current one if allowed, else the other pose mode, else Finger. */
export function fallbackMode(profile, mode) {
  if (profile.modes.includes(mode)) return mode;
  const swap = { elbow: "upper", upper: "elbow" }[mode];
  if (swap && profile.modes.includes(swap)) return swap;
  return profile.modes.includes("finger") ? "finger" : profile.modes[0];
}

/**
 * Gait output → joint values. deltas = [L-Elbow, R-Elbow, R-Knee, L-Knee], each
 * (a − B_BASE) within ±ANGLE_RANGE, times profile.gaitSigns, added to neutral at profile.gaitJoints.
 * For Quaddle this returns exactly today's angles.
 */
export function gaitValues(profile, deltas) {
  const v = profile.neutral.slice();
  profile.gaitJoints.forEach((id, k) => {
    v[profile.jointIds.indexOf(id)] += profile.gaitSigns[k] * deltas[k];
  });
  return clampToProfile(profile, v);
}

/** values (profile.jointIds order) → flat [id, angle, id, angle, ...]. */
export function jointPairs(profile, values) {
  const out = [];
  profile.jointIds.forEach((id, i) => out.push(id, values[i]));
  return out;
}

/**
 * Petoi command encoder (from WebCoding), moved here from index.html unchanged.
 * - lowercase (e.g. 'i'): ASCII text  "i2 25 3 25..."
 * - UPPERCASE (e.g. 'I' = T_INDEXED_SIMULTANEOUS_BIN): binary
 *   bytes [token..., param0&0xff, ..., 126('~')] as "bytes:[...]"
 */
export function encodeCommand(token, params) {
  if (token.charCodeAt(0) >= 65 && token.charCodeAt(0) <= 90) {
    const byteArray = [];
    for (let i = 0; i < token.length; i++) byteArray.push(token.charCodeAt(i));
    for (let i = 0; i < params.length; i++) byteArray.push(params[i] & 0xff);
    byteArray.push(126); // '~' terminator for binary tokens
    return "bytes:" + JSON.stringify(byteArray);
  }
  return params.length > 0 ? `${token}${params.join(" ")}` : token;
}

/**
 * Bytes of one binary `I` frame → `I` frames of at most maxLen bytes, pairs split evenly.
 * Over BLE each frame then fits one write: the ESP32 runs a command once 10 ms pass
 * without a new write (bleUart.h readBle), so a 22-byte frame sent as 20 + 2 can be cut.
 * Anything else comes back unchanged as [bytes].
 */
export function splitIFrame(bytes, maxLen) {
  const isI = bytes.length > 2 && bytes[0] === 73 && bytes[bytes.length - 1] === 126; // 'I' … '~'
  if (!isI || bytes.length <= maxLen) return [bytes];
  const nPairs = (bytes.length - 2) / 2;
  const frames = Math.ceil(nPairs / Math.floor((maxLen - 2) / 2));
  const perFrame = Math.ceil(nPairs / frames);
  const out = [];
  for (let p = 0; p < nPairs; p += perFrame) {
    const pairs = bytes.slice(1 + 2 * p, 1 + 2 * Math.min(p + perFrame, nPairs));
    out.push(Uint8Array.of(73, ...pairs, 126));
  }
  return out;
}

/**
 * Serial text after `?` → id of the profile whose `models` has an exact line, else null.
 * Only complete lines count: an unterminated "Bittle X" may still become "Bittle X+Arm".
 */
export function profileIdFromReply(text) {
  const lines = String(text).split(/\r?\n|\r/);
  lines.pop(); // the text after the last line break is not a complete line
  for (const line of lines) {
    const model = line.trim();
    for (const p of Object.values(ROBOT_PROFILES)) {
      if (p.models.includes(model)) return p.id;
    }
  }
  return null;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);

/** control.py _vec_angle: degrees between a and b (0 if either is zero-length). */
export function vecAngleDeg(a, b) {
  const n = norm(a) * norm(b);
  if (!n) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / n))) * 180) / Math.PI;
}

/** control.py _get_neck_angle → { neckH, neckV }. */
export function neckAngles(ls, rs, nose) {
  const mid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2, (ls[2] + rs[2]) / 2];
  const midNose = sub(nose, mid);
  const leftMid = sub(mid, ls);
  const planeNormal = cross(leftMid, midNose);
  const frontDir = cross(planeNormal, leftMid);
  const pan = vecAngleDeg(frontDir, midNose);
  const axis = dot(cross(midNose, frontDir), planeNormal) > 0 ? -1 : 1;
  const tiltRad = (vecAngleDeg(midNose, leftMid) * Math.PI) / 180;
  const sl = norm(leftMid);
  const tilt = sl ? (norm(midNose) * Math.sin(tiltRad) - (sl * 2) / 3) / (sl / 3) : 0;
  return { neckH: axis * pan, neckV: (Math.atan(tilt) * 180) / Math.PI - 75 };
}

/** control_cat shoulder: 60 − angle(hip−shoulder, elbow−shoulder). */
export function shoulderAngle(shoulder, hip, elbow) {
  return 60 - vecAngleDeg(sub(hip, shoulder), sub(elbow, shoulder));
}

/** control_cat elbow: angle(shoulder−elbow, wrist−elbow) − 75. */
export function elbowAngle(shoulder, elbow, wrist) {
  return vecAngleDeg(sub(shoulder, elbow), sub(wrist, elbow)) - 75;
}

/** control_cat spine: shoulder-line vs hip-line angle / 4, signed by which side is longer. */
export function spineAngle(ls, rs, lh, rh) {
  const s = vecAngleDeg(sub(rs, ls), sub(rh, lh)) / 4;
  return s * Math.sign(norm(sub(rs, rh)) - norm(sub(ls, lh)));
}

/**
 * control_loop, generic over profile.imitation constants.
 * Output order is [0,1,8,9,10,11,12,13,14,15]: the profile's jointIds must use that order.
 */
export function imitationValues(profile, a) {
  const c = profile.imitation;
  return [
    a.neckH,
    c.headTiltOffset + a.neckV,
    a.shoulderL, // 8 sFL
    a.shoulderR, // 9 sFR
    c.backShoulder + a.spine, // 10 sBR
    c.backShoulder - a.spine, // 11 sBL
    a.elbowL, // 12 kFL
    a.elbowR, // 13 kFR
    c.backKneeBase - a.spine / c.backKneeSpineDiv, // 14 kBR
    c.backKneeBase + a.spine / c.backKneeSpineDiv, // 15 kBL
  ];
}
