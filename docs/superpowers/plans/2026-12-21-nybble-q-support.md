# Robot profiles + Nybble Q support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Nybble Q follow a person in the camera, in Elbow & Knee mode (OpenCat-Imitation's mapping) and Finger mode (front legs). Build it so a teammate's **Bittle X** support can land as one more profile entry, with few or no edits to `index.html`.

**Architecture:** A pure ES module `app/robot-profiles.js` describes each robot as data: its joints, limits, neutral pose, detection names, connect commands, pose mapping and mapping constants. It also holds the math, tested with `node --test`. `app/index.html` reads those fields and never checks a robot's name. The robot is detected with `?` on connect, with a Robot menu built from the profiles as the fallback.

**Tech Stack:** Plain JS in the browser (no build). MediaPipe Tasks (already vendored). Node 26 `node:test`. No new dependencies.

**Two PRs, stacked:**

| PR | Branch | Contents | Behaviour change |
|---|---|---|---|
| **A: robot profiles base** | `feature/robot-profiles` (from `main`) | Part A: module, Quaddle profile, Robot menu, profile-driven queue, `?` detection, pose-mapping dispatch, "Adding a robot" README section | Quaddle: none, except that `?` is sent on connect before `z1`/`gb` |
| **B: Nybble Q** | `feature/nybble-q` (from A) | Part B: Nybble Q profile, imitation math and controller, docs, hardware check | Adds Nybble Q |

PR A should merge first, and the Bittle X work rebases onto it. The worktree at `/Users/kaikai/projects/petoi codes/CamWalkingGame-nybble-q` is on `feature/nybble-q` with no commits yet. Rename that branch to `feature/robot-profiles` for Part A, then branch `feature/nybble-q` from it for Part B. This plan is the first commit on `feature/robot-profiles`.

---

## Decisions (Kai, 2026-12-21/22)

- Nybble Q first. Classic Nybble on the NyBoard (`OpenCat-Quadruped-Robot`, `MODEL "Nybble"`) comes later.
- Elbow & Knee mode on Nybble Q ports **OpenCat-Imitation**, including its nose-only head estimate, kept as is.
- Finger mode on Nybble Q drives the **front legs**. The head and back legs hold the firmware `balance` posture.
- Body Follow stays Quaddle-only.
- The robot is detected with `?` over USB/Bluetooth. The Robot menu, saved in localStorage, is the fallback, and it is the only way to choose over Wi-Fi.
- To make merging Bittle X easier, robots are described as profile data and split into a base PR plus a robot PR.

## Facts this plan relies on (source-read, not hardware-tested)

| Fact | Source |
|---|---|
| Nybble Q build: `MODEL "Nybble Q"`; 11 DOF (2 head, 1 tail, 8 legs) | `OpenCatEsp32-Quadruped-Robot/src/OpenCat.h:100-107`, `OpenCatEsp32.ino:4` (main `6f7c226`) |
| Bittle X builds on the same firmware: `MODEL "Bittle X"`, `"Bittle X+Arm"`, `"Bittle X+VT"` | same `OpenCat.h:111-121` |
| Nybble angle limits: j0 −120…120, j1 −75…35, j8/9 −200…80, j10/11 −80…200, j12–15 −80…80 | same `OpenCat.h`, Nybble `angleLimit[]` |
| `balance`: j8–15 = 30, 30, −30, −30, 30, 30, −30, −30; head 0 | `InstinctNybbleESP.h:1039` |
| `I` parses (int8 index, int8 angle) pairs | `reaction.h:1078-1081` |
| `?` replies with `MODEL`, then the version, one per line | `reaction.h:402-406` |
| `z` toggles random behaviour (ignores its argument); `g` with no argument toggles gyro balance. So Quaddle's `z1`/`gb` must not go to Nybble Q | `reaction.h:494-507` |
| OpenCat-Imitation formulas. Nybble constants: head tilt −45, back shoulders −45 ± spine, back knees −30 ∓ spine/2. Bittle constants: 0, −34 ± spine, 85 ∓ spine/3 (written for the original Bittle, not checked for Bittle X) | `PetoiCamp/OpenCat-Imitation` `opencat_imitation/control.py` |

## Profile schema (the contract with the Bittle X work)

```js
{
  id: "nybbleQ",                 // key in ROBOT_PROFILES, stored in localStorage
  label: "Nybble Q",             // Robot menu text
  models: ["Nybble Q"],          // exact firmware MODEL lines that select this profile
  jointIds: [...],               // joints this robot is sent, in the order of every values array
  neutral: [...],                // resting angle per jointIds entry
  limits: [[lo, hi], ...] | null,// per jointIds entry; null = int8 only
  gaitJoints: [a, b, c, d],      // joints driven by the 4-value gait output [L-Elbow, R-Elbow, R-Knee, L-Knee]
                                 //   (Finger mode, and Elbow & Knee mode when poseMapping is "stretch")
  poseMapping: "stretch" | "imitation", // Elbow & Knee mode controller (POSE_CONTROLLERS key)
  imitation: { headTiltOffset, backShoulder, backKneeBase, backKneeSpineDiv } | null,
  initCmds: [{ token, params, label }], // sent after connect
  bodyFollow: true | false,      // Body Follow mode allowed
}
```

A schema test (Task A1) checks every profile, so a new entry fails fast if it is inconsistent.

## File structure

- **Create** `app/robot-profiles.js`: profiles, `encodeCommand` (moved unchanged), `jointPairs`, `clampToProfile`, `gaitValues`, `profileIdFromReply`. Part B adds the imitation math. No DOM.
- **Create** `tests/robot-profiles.test.mjs`: schema, round-trip and math tests.
- **Modify** `app/index.html`: import, profile state, Robot menu, generalised queue, detection, pose dispatch. Part B adds the imitation controller.
- **Modify** `README.md`: "Adding a robot" (A), "Which robots" FAQ (B).

Line numbers below refer to `app/index.html` at `91eb104`.

---

# Part A: robot profiles base (PR A, `feature/robot-profiles`)

### Task A1: Module with the Quaddle profile, tests first

**Files:** Create `tests/robot-profiles.test.mjs` and `app/robot-profiles.js`.

- [ ] **Step 1: Write the failing tests**

```js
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
    assert.ok(["stretch", "imitation"].includes(p.poseMapping), `${p.id}: poseMapping`);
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
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd "/Users/kaikai/projects/petoi codes/CamWalkingGame-nybble-q" && node --test tests/`
Expected: FAIL, `Cannot find module '.../app/robot-profiles.js'`.

- [ ] **Step 3: Write the module**

```js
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

/** Clamp to the profile's limits and to int8 (binary `I`), then round. */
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

/** Serial text after `?` → id of the profile whose `models` has an exact line, else null. */
export function profileIdFromReply(text) {
  for (const line of String(text).split(/\r?\n|\r/)) {
    const model = line.trim();
    for (const p of Object.values(ROBOT_PROFILES)) {
      if (p.models.includes(model)) return p.id;
    }
  }
  return null;
}
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `node --test tests/`
Expected: `# pass 6`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add app/robot-profiles.js tests/robot-profiles.test.mjs
git commit -m "Add robot profile module with the Quaddle profile"
```

### Task A2: Import the module (Quaddle unchanged)

- [ ] **Step 1: Import** below the MediaPipe import (`:1569-1573`):

```js
    import {
      ROBOT_PROFILES,
      gaitValues,
      jointPairs,
      encodeCommand,
      profileIdFromReply,
    } from "./robot-profiles.js";
```

- [ ] **Step 2: Delete the inline `encodeCommand`** (`:3643-3658`, comment plus function).
- [ ] **Step 3: Quaddle constants from the profile** (`:2064-2065`):

```js
    const B_BASE = ROBOT_PROFILES.quaddle.neutral;
    const ROBOT_JOINT_IDS = ROBOT_PROFILES.quaddle.jointIds;
```

- [ ] **Step 4: Verify.** `node --test tests/` passes. Open the app through `AutorunMac.command` and confirm the console has no errors. A Quaddle on USB moves as before in Elbow & Knee mode.
- [ ] **Step 5: Commit** `git commit -am "Use robot-profiles module for encodeCommand and Quaddle constants"`

### Task A3: Profile state, Robot menu from profiles, Body Follow gate

- [ ] **Step 1: State and setter.** Add after the `ANGLE_SEND_MIN_DELTA` block (`:2097`):

```js
    const ROBOT_PROFILE_STORAGE_KEY = "camWalkingGame.robotProfile";
    let robotProfileId = (() => {
      const saved = localStorage.getItem(ROBOT_PROFILE_STORAGE_KEY);
      return saved && ROBOT_PROFILES[saved] ? saved : "quaddle";
    })();
    function activeProfile() {
      return ROBOT_PROFILES[robotProfileId];
    }
    /** source: "menu" | "detected" */
    function setRobotProfile(id, { source = "menu" } = {}) {
      if (!ROBOT_PROFILES[id]) return;
      const changed = id !== robotProfileId;
      robotProfileId = id;
      localStorage.setItem(ROBOT_PROFILE_STORAGE_KEY, id);
      const sel = document.getElementById("robotProfileSelect");
      if (sel) sel.value = id;
      if (changed) {
        playerStates.clear();
        clearAllCmdQueues();
        lastControlSnapshot = null;
        if (!activeProfile().bodyFollow && trackMode === "eye") setTrackMode("elbow");
      }
      applyTrackModeChrome();
      addConsoleMessage(
        "Robot: " + activeProfile().label + (source === "detected" ? " (detected)" : ""),
        "good"
      );
    }
```

- [ ] **Step 2: Menu markup.** Insert before `btnHelp` in `.bar-actions` (`:1336`):

```html
        <label class="robot-profile">
          <span data-i18n="robotLabel">Robot</span>
          <select id="robotProfileSelect"></select>
        </label>
```

Fill it from the profiles, next to the other event listeners (`:7850` area):

```js
    {
      const sel = document.getElementById("robotProfileSelect");
      for (const p of Object.values(ROBOT_PROFILES)) {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.label;
        sel.append(opt);
      }
      sel.value = robotProfileId;
      sel.addEventListener("change", () => setRobotProfile(sel.value));
    }
```

- [ ] **Step 3: i18n.** Add `robotLabel: "Robot",` to `I18N.en` and `robotLabel: "机器人",` to `I18N.zh`, next to `trackModeAria`.
- [ ] **Step 4: Body Follow gate.** In `applyTrackModeChrome()` (`:7767`), after the mode-button loop:

```js
      const eyeBtn = document.getElementById("modeEye");
      if (eyeBtn) eyeBtn.disabled = !activeProfile().bodyFollow;
```

- [ ] **Step 5: Verify.** The menu shows Quaddle and Body Follow is enabled. After a reload the choice is still there.
- [ ] **Step 6: Commit** `git commit -am "Add Robot menu built from robot profiles"`

### Task A4: Profile-driven send queue

- [ ] **Step 1: `estimateJointMoveMs`** (`:4425`):

```js
        const prev = fromAngles ? fromAngles[i] : activeProfile().neutral[i];
```

- [ ] **Step 2: `flushCommandQueue`.** Replace the `params` loop and `encodeCommand("I", params)` (`:4461-4465`) with:

```js
      const command = encodeCommand("I", jointPairs(activeProfile(), angles));
```

- [ ] **Step 3: Extract the queue tail of `updateGaitControl`** (`:4572-4596`) into a shared function:

```js
    /** Push the latest target (activeProfile().jointIds order) and send when idle. */
    function queueJointValues(values, { queueKey, robotIds, updateHud }) {
      if (!connectedRobotsOrdered().length) {
        if (updateHud) {
          statControlEl.textContent = t("notConnected") + " a=[" + values.join(",") + "]";
        }
        return { a: values, sent: false };
      }
      const q = getCmdQueue(queueKey);
      q.latestAngles = values.slice();
      q.robotIds = robotIds;
      if (q.busy) {
        if (updateHud) statControlEl.textContent = "a=[" + values.join(",") + "] (latest)";
        return { a: values, sent: false, queued: true };
      }
      flushCommandQueue(queueKey, robotIds);
      return { a: values, sent: true };
    }
```

The end of `updateGaitControl` becomes:

```js
      if (readyCount < 4) {
        if (updateHud) statControlEl.textContent = t("expandMotion");
        return null;
      }
      const values = gaitValues(activeProfile(), angles.map((v, i) => v - B_BASE[i]));
      return queueJointValues(values, { queueKey, robotIds, updateHud });
```

- [ ] **Step 4: Verify.** `node --test tests/` passes. On a Quaddle, both modes behave as before, and the serial log still shows `I[I,2,…,3,…,4,…,5,…,~]`.
- [ ] **Step 5: Commit** `git commit -am "Send the active profile's joints from the queue"`

### Task A5: Pose-mapping dispatch

- [ ] **Step 1: Add the dispatch table** after `updateGaitControl`:

```js
    /** Elbow & Knee mode controllers, keyed by profile.poseMapping. */
    const POSE_CONTROLLERS = {
      stretch({ pitches, st, ctl }) {
        if (
          !st.calibLocked &&
          (st.readyGate.phase === READY_PHASE.READY_FLASH ||
            st.readyGate.phase === READY_PHASE.CONTROLLING)
        ) {
          lockStretchCalibration(st, pitches);
        }
        return updateGaitControl(pitches, ctl);
      },
    };
```

- [ ] **Step 2: Use it in the pose path** (`:5964-6007`). Delete the `// At READY: lock stretch pose` block (`:5964-5971`) and replace the `updateGaitControl(pitches, { … });` call with:

```js
            const ctl = {
              allowSend: allowSend && queueKey !== "__none__",
              trackers: st.trackers,
              angleFilters: st.angleFilters,
              now,
              queueKey,
              robotIds,
              readyPhase: st.readyGate.phase,
              statusHint,
              updateHud: pi === 0 || (asg && asg.column === 0),
            };
            POSE_CONTROLLERS[activeProfile().poseMapping]({ pts, pitches, st, ctl });
```

- [ ] **Step 3: Verify.** Quaddle in Elbow & Knee mode: READY locks the calibration and control works as before.
- [ ] **Step 4: Commit** `git commit -am "Dispatch Elbow & Knee control by profile poseMapping"`

### Task A6: Detect the robot with `?`; per-profile connect commands

- [ ] **Step 1: Detection** above `sendConnectInitCmds` (`:4380`):

```js
    const MODEL_QUERY_TIMEOUT_MS = 1000;
    /** USB/BLE only: send `?`, read MODEL from the serial buffer. null if no known reply. */
    async function detectRobotProfile() {
      if (!transport.isConnected()) return null;
      const from = transport.serialBuffer.length;
      await transport.send("?", { addNewline: true, logConsole: false, logSerial: false });
      const start = Date.now();
      while (Date.now() - start < MODEL_QUERY_TIMEOUT_MS) {
        const id = profileIdFromReply(transport.serialBuffer.slice(from));
        if (id) return id;
        await new Promise((r) => setTimeout(r, 20));
      }
      return null;
    }
```

- [ ] **Step 2: In `sendConnectInitCmds`**, delete the fixed `cmds` array and start the async block with:

```js
      (async () => {
        if (serial) {
          let id = null;
          try {
            id = await detectRobotProfile();
          } catch (e) {
            addConsoleMessage("Robot query failed: " + (e.message || e), "warn");
          }
          if (id) setRobotProfile(id, { source: "detected" });
          else addConsoleMessage("Robot not detected; using " + activeProfile().label + " (Robot menu)", "warn");
        }
        const cmds = activeProfile().initCmds.map((c) => ({
          command: encodeCommand(c.token, c.params),
          token: c.token,
          label: c.label,
        }));
        for (const item of cmds) {
          // …existing loop body unchanged…
        }
      })();
```

Over Wi-Fi (`ip` set, `serial` false) nothing is detected, and the menu value is used.

- [ ] **Step 3: Verify.** A Quaddle on USB gives `Robot: Quaddle (detected)`, then `Sent z1`, then `Sent gb`. Connecting over Wi-Fi still sends `z1` and `gb`.
- [ ] **Step 4: Commit** `git commit -am "Detect the robot with ? on connect; send each profile's init commands"`

### Task A7: README "Adding a robot" and PR A

- [ ] **Step 1:** Add a short `## Adding a robot` section to `README.md`:
  1. Add an entry to `ROBOT_PROFILES` in `app/robot-profiles.js`, using the schema from this plan.
  2. Use the firmware's exact `MODEL` string in `models`, from its `OpenCat.h`.
  3. Run `node --test tests/`; the schema test checks the entry.
  4. If the robot needs a new Elbow & Knee mapping, add a function to `POSE_CONTROLLERS` in `index.html` and name it in `poseMapping`.
  5. Add a test block for the robot.
- [ ] **Step 2: Commit** `git commit -am "docs: how to add a robot profile"`
- [ ] **Step 3:** Push `feature/robot-profiles` and open PR A, once Kai says to push. Send the profile schema to the Bittle X teammate.

---

# Part B: Nybble Q (PR B, `feature/nybble-q`, branched from `feature/robot-profiles`)

### Task B1: Nybble Q profile and imitation math, tests first

- [ ] **Step 1: Append the failing tests** to `tests/robot-profiles.test.mjs`. Add `neckAngles, shoulderAngle, elbowAngle, spineAngle, imitationValues` to the import list at the top.

```js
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

test("Nybble Q finger deltas move the front legs from balance; the rest hold", () => {
  // [L-index→8, R-index→9, R-middle→13, L-middle→12]
  assert.deepEqual(gaitValues(NQ, [10, -10, 5, -5]), [0, 0, 40, 20, -30, -30, 25, 35, -30, -30]);
});

test("profileIdFromReply finds Nybble Q", () => {
  assert.equal(profileIdFromReply("noise\r\nNybble Q\r\nB01_261206\r\n"), "nybbleQ");
});
```

- [ ] **Step 2: Run `node --test tests/` and confirm the new tests fail** (`ROBOT_PROFILES.nybbleQ` is undefined; the imports are missing).

- [ ] **Step 3: Add the profile and the math** to `app/robot-profiles.js`. Add this entry inside `ROBOT_PROFILES`, after `quaddle`:

```js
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
    gaitJoints: [8, 9, 13, 12], // finger: index → shoulders, middle → front knees (signs unverified)
    poseMapping: "imitation",
    imitation: { headTiltOffset: -45, backShoulder: -45, backKneeBase: -30, backKneeSpineDiv: 2 }, // control.py, Nybble
    initCmds: [], // z / g are toggles on this firmware: send nothing
    bodyFollow: false,
  },
```

Then append the math:

```js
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
```

- [ ] **Step 4: Run `node --test tests/`.** Expected: `# pass 16`, `# fail 0`.
- [ ] **Step 5: Commit**

```bash
git add app/robot-profiles.js tests/robot-profiles.test.mjs
git commit -m "Add Nybble Q profile and OpenCat-Imitation math"
```

### Task B2: Imitation controller for Elbow & Knee mode

- [ ] **Step 1:** Add `neckAngles, shoulderAngle, elbowAngle, spineAngle, imitationValues, clampToProfile` to the `index.html` import.
- [ ] **Step 2: Add the controller** above `POSE_CONTROLLERS`:

```js
    const IMITATION_KEYS = ["neckH", "neckV", "shoulderL", "shoulderR", "elbowL", "elbowR", "spine"];

    /** OpenCat-Imitation. Each angle keeps its last value while its landmarks are hidden. */
    function updateImitationPoseControl(pts, st, ctl) {
      const p = (idx) => {
        const q = pts[idx];
        return q && q.vis >= VIS_MIN ? [q.x, q.y, 0] : null;
      };
      const nose = p(POSE.NOSE);
      const ls = p(POSE.LEFT_SHOULDER), rs = p(POSE.RIGHT_SHOULDER);
      const le = p(POSE.LEFT_ELBOW), re = p(POSE.RIGHT_ELBOW);
      const lw = p(POSE.LEFT_WRIST), rw = p(POSE.RIGHT_WRIST);
      const lh = p(POSE.LEFT_HIP), rh = p(POSE.RIGHT_HIP);
      if (!st.imitation) {
        st.imitation = {
          raw: Object.fromEntries(IMITATION_KEYS.map((k) => [k, 0])),
          filters: Object.fromEntries(
            IMITATION_KEYS.map((k) => [
              k,
              new OneEuroFilter(ANG_FILTER_MINCUTOFF, ANG_FILTER_BETA, ANG_FILTER_DCUTOFF),
            ])
          ),
        };
      }
      const r = st.imitation.raw;
      if (nose && ls && rs) Object.assign(r, neckAngles(ls, rs, nose));
      if (ls && lh && le) r.shoulderL = shoulderAngle(ls, lh, le);
      if (rs && rh && re) r.shoulderR = shoulderAngle(rs, rh, re);
      if (ls && le && lw) r.elbowL = elbowAngle(ls, le, lw);
      if (rs && re && rw) r.elbowR = elbowAngle(rs, re, rw);
      if (ls && rs && lh && rh) r.spine = spineAngle(ls, rs, lh, rh);
      const f = {};
      for (const k of IMITATION_KEYS) f[k] = st.imitation.filters[k].filter(r[k], ctl.now);
      const profile = activeProfile();
      const values = clampToProfile(profile, imitationValues(profile, f));
      lastControlSnapshot = { phase: ctl.allowSend ? "control" : "gated", a: values, queueKey: ctl.queueKey };
      const q = getCmdQueue(ctl.queueKey);
      if (!ctl.allowSend) {
        holdCmdQueue(q);
        if (ctl.updateHud) statControlEl.textContent = ctl.statusHint || t("waitReady");
        return null;
      }
      q.held = false;
      if (ctl.updateHud) statCalibEl.textContent = profile.label + " · imitation";
      return queueJointValues(values, ctl);
    }
```

- [ ] **Step 3: Register it** in `POSE_CONTROLLERS`:

```js
      imitation({ pts, st, ctl }) {
        return updateImitationPoseControl(pts, st, ctl);
      },
```

- [ ] **Step 4: Verify without a robot.** Choose Nybble Q, start the camera and pass the countdown. The status line shows `a=[…]` with 10 values: arms down gives about `60,60` at positions 3–4, a horizontal arm gives about `-30`, and the knees stay at 80 or below. The menu now lists Quaddle and Nybble Q, and Body Follow is disabled on Nybble Q.
- [ ] **Step 5: Commit** `git commit -am "Drive Nybble Q from the OpenCat-Imitation mapping in Elbow & Knee mode"`

### Task B3: Docs

- [ ] **Step 1:** `README.md:109`: robots are Quaddle and **Nybble Q (experimental)**. Nybble Q works in Elbow & Knee mode (head, front legs and torso twist, ported from OpenCat-Imitation) and in Finger mode. Body Follow is Quaddle-only. Classic Nybble (NyBoard) and Bittle are not supported yet; PRs welcome, see "Adding a robot". Keep the existing links.
- [ ] **Step 2:** Add one help line in en and zh after the Bluetooth bullet (`:1607`, `:1812`): the robot is detected on connect; over Wi-Fi, pick it in the Robot menu.
- [ ] **Step 3: Commit** `git commit -am "docs: Nybble Q support in README and help"`

### Task B4: Hardware check on a Nybble Q (Kai)

- [ ] `?` over USB **and** Bluetooth gives `Robot: Nybble Q (detected)`, and no `z1`/`gb` is sent.
- [ ] Elbow & Knee mode: the head follows nose tilt, the front shoulders lift with the arms, the elbows bend the front knees, and a torso twist moves the back legs. Note any joint that goes the wrong way (left/right swap or sign).
- [ ] Finger mode: index bend moves the front shoulders, middle bend moves the front knees, and the back legs hold.
- [ ] Gyro balance: check whether the firmware's balance adjustment fights the `I` stream (`reaction.h:1074` subtracts `currentAdjust`). If it does, that's a separate decision (gyro off on connect).
- [ ] The motion is smooth with the Quaddle timing constants (`JOINT_TRANSFORM_*`).
- [ ] Wi-Fi works with the menu set to Nybble Q.
- [ ] Handedness (review of PR B): your left arm should move the robot's left front leg (j8, knee j12). Head pan (j0) and torso twist (j10/11/14/15) signs are the reverse of OpenCat-Imitation, which flips the frame. Check all four directions.
- [ ] First frame after READY: the arms-up ready pose sends the front shoulders to about −120 in one move. Check that this is acceptable.
- [ ] Joints never seen (face or wrists out of frame) hold the balance posture, except the back shoulders at −45 (OpenCat-Imitation's constant).

## Known gaps (not fixed in this plan)

- The angle chart and the debug HUD line (`:6057-6060`) still show Quaddle's 4 joints. The chart gets no samples in imitation mode.
- Handedness differs from OpenCat-Imitation. It flips the camera frame (`cv2.flip` in `imitation.py`) before pose estimation, so there the user's right arm drives the robot's left leg (robot facing the user, like a mirror). This app follows its own rule (person and robot face the same way, as for Quaddle and Finger mode): the user's left drives the robot's left, and head pan and torso twist signs are the reverse of the original. Switching to the mirror behaviour is a small change in `updateImitationPoseControl` (swap the L/R landmarks and negate x). Decision pending hardware check.
- The ready flow (knees in frame, arms up for the countdown) is Quaddle's, reused for Nybble Q.
- Nybble Q's knee limits (±80) are narrower than classic Nybble's, so a straight arm (105) clamps to 80.
- The `· imitation` status text is English only.
- The tail (joint 2) is not driven.
- Head tracking is OpenCat-Imitation's nose-only estimate, kept as is (Kai, 2026-12-21). Pan reacts to a head turn or a sideways tilt alike. Nod reacts to nose height relative to shoulder width, so shrugging or leaning also moves it. Using the eye and ear landmarks was considered and deferred.
- `imitationValues` assumes the joint order `[0,1,8,9,10,11,12,13,14,15]`. A Bittle X imitation profile would use the same order. Its constants would come from the Bittle branch of `control.py`, which has not been checked on Bittle X.
- Settled by Kai (2026-12-22): Nybble Q and Bittle X run `OpenCatEsp32-Quadruped-Robot`, the firmware the limits above come from. The `MODEL "Nybble Q"` build in `OpenCatEsp32S3` is not the shipping one.
