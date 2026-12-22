// app/robot-profiles.js
// Robot data + pose math. Pure: no DOM. Tested by tests/robot-profiles.test.mjs.
// To add a robot: add an entry here (schema in the README, "Adding a robot").

export const ROBOT_PROFILES = {
  quaddle: {
    id: "quaddle",
    label: "Quaddle",
    models: ["Quaddle"],
    jointIds: [2, 3, 4, 5], // L-Elbow, R-Elbow, R-Knee, L-Knee
    neutral: [5, 5, 25, 25],
    limits: null,
    gaitJoints: [2, 3, 4, 5],
    poseMapping: "stretch",
    imitation: null,
    initCmds: [
      { token: "z", params: ["1"], label: "z1" },
      { token: "g", params: ["b"], label: "gb" },
    ],
    bodyFollow: true,
  },
};

/** Clamp to the profile's limits and to ±125 (inside int8 for binary `I`), then round. */
export function clampToProfile(profile, values) {
  return values.map((v, i) => {
    const [lo, hi] = profile.limits ? profile.limits[i] : [-125, 125];
    return Math.round(Math.max(lo, -125, Math.min(hi, 125, v)));
  });
}

/**
 * Gait output → joint values. deltas = [L-Elbow, R-Elbow, R-Knee, L-Knee], each
 * (a − B_BASE) within ±ANGLE_RANGE, added to neutral at profile.gaitJoints.
 * For Quaddle this returns exactly today's angles.
 */
export function gaitValues(profile, deltas) {
  const v = profile.neutral.slice();
  profile.gaitJoints.forEach((id, k) => {
    v[profile.jointIds.indexOf(id)] += deltas[k];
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
