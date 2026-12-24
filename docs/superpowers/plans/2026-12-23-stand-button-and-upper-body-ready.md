# Stand button, and an Upper Body ready step

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** (1) A **Stand** button that puts the robot back in its standing pose. (2) Upper Body mode gets its own ready step: it no longer asks for legs or knees, and its prompts describe Upper Body, not the Elbow & Knee stretch.

**Architecture:** Each profile gets a `standCmd` (text command). The button sends it to every connected robot through `sendRobotCommand`, and runs the existing `resetCalibration()`, so live tracking stops overwriting the pose until each player does the ready step again. Upper Body passes its own `isLegal`, `armedText`, `illegalText` and `readyFlashText` to the existing `updateReadyGateState`.

**Tech Stack:** Vanilla ES module in `app/index.html`, data in `app/robot-profiles.js`, `node --test tests/`.

**Branch:** `feature/stand-and-upper-ready`, stacked on `feature/nybble-modes` (03467d9). Worktree: `/Users/kaikai/projects/petoi codes/CamWalkingGame-stand`.

---

## Facts (read from firmware source)

- `up` and `balance` are the same standing pose in `OpenCatEsp32-Quadruped-Robot/src/InstinctNybbleESP.h:1039,1066`: shoulders 30, 30, −30, −30 and knees 30, 30, −30, −30. That is also `nybbleQ.neutral`.
- Classic Nybble has `up` too (`OpenCat-Quadruped-Robot/src/InstinctNybble.h:460`).
- **Unverified:** Quaddle's firmware is not in the local clones, so whether `kup` works on Quaddle is not checked. The hardware check covers it.
- **Unverified:** on the ESP firmware, `kup` should not turn gyro balance back on (only rest, `d`, calibrate, follow and `fd` do, `reaction.h:368-374`). Not confirmed on hardware.

## Today's ready step (why Upper Body needs its own)

Kai calls this the pairing step: the app maps a person's skeleton and locks onto them.

The ready step runs before control starts. Each step and the matching code:

1. **Legal pose:** `isLegalSitOrStand` (`index.html:2522`) needs shoulders, hips and **at least one knee** in frame. Upper Body doesn't use knees, so a person framed from the waist up never gets past "Invalid pose".
2. **Start gesture:** `armsOverShoulders`. The prompt `raiseArmsPrompt` says "Fully extend arms and legs, raise elbows above shoulders". The legs part, and the stretch, don't apply.
3. **Countdown:** 3, 2, 1.
4. **READY flash:** `readyFlash-body` says "Start moving your arms and legs!".

In Elbow & Knee mode, READY also locks the stretch calibration. Upper Body has no calibration, so its controller ignores the lock.

## Decisions (Kai approved all, 2026-12-23; hips stay required for Upper Body pairing, because the shoulder and spine math reads them)

- **Stand during tracking (Kai: yes):** after Stand, control pauses until each player does the ready step again (raise elbows, then 3-2-1). Otherwise the next camera frame would move the robot straight out of the pose.
- **Upper Body start gesture:** keep "raise both elbows above your shoulders". It's a deliberate "I'm ready" sign, and it already works without knees.
- **Body Follow:** Stand also turns **Step** off.
- **Quaddle:** `standCmd` is `kup` too, flagged unverified.

---

### Task 1: `standCmd` in each profile

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Failing test.** In `every profile is self-consistent`, add:

```js
    assert.ok(p.standCmd && typeof p.standCmd.token === "string", `${p.id}: standCmd`);
```

Then add a new test:

```js
test("Stand sends the firmware's up skill", () => {
  for (const p of Object.values(ROBOT_PROFILES)) {
    assert.equal(encodeCommand(p.standCmd.token, p.standCmd.params), "kup", p.id);
  }
});
```

- [ ] **Step 2:** `node --test tests/`. Expected: FAIL (no `standCmd`).
- [ ] **Step 3:** Add to all three profiles:

```js
    standCmd: { token: "k", params: ["up"], label: "kup" }, // standing pose (Instinct*.h `up`)
```

On Quaddle, add the comment `// kup on Quaddle firmware: unverified`.

- [ ] **Step 4:** `node --test tests/`. Expected: all pass.
- [ ] **Step 5:** Commit `Profiles: standCmd (kup)`.

### Task 2: Stand button

**Files:** `app/index.html`

- [ ] **Step 1: Button.** In `.bar-actions`, after `btnResetCalib`:

```html
        <button type="button" id="btnStand" data-i18n="stand" data-i18n-title="standTitle">🧍 Stand</button>
```

Style it with the `#btnResetCalib` rules (add `#btnStand` to both selectors at lines ~98 and ~112).

- [ ] **Step 2: Strings.**
  - en: `stand: "🧍 Stand"`, `standTitle: "Put the robot back in its standing pose; tracking waits for the ready step again"`.
  - zh: `stand: "🧍 站立"`, `standTitle: "让机器人回到站立姿势；之后需重新完成准备动作"`.
- [ ] **Step 3: Handler.**

```js
    function standRobot() {
      if (trackMode === "eye") eyeStopWalk(performance.now());
      resetCalibration(); // clears queues and restarts every player's ready step
      const c = activeProfile().standCmd;
      if (!connectedRobotsOrdered().length) {
        addConsoleMessage("Stand: " + t("notConnected"), "warn");
        return;
      }
      sendRobotCommand(encodeCommand(c.token, c.params), { token: c.token })
        .then(() => addConsoleMessage("Sent " + c.label, "good"))
        .catch((e) => addConsoleMessage(c.label + " failed: " + (e.message || e), "warn"));
    }
    document.getElementById("btnStand").addEventListener("click", standRobot);
```

- [ ] **Step 4: Check that `sendRobotCommand` returns a rejecting promise on a timeout, and that `resetCalibration()` is safe in Finger and Body Follow modes.** Read both functions. If either isn't, adjust the handler, and write down what was found.
- [ ] **Step 5:** Run the syntax check (extract the module script, `node --check`) and `node --test tests/`. Commit `Stand button: send the robot's standing pose and restart the ready step`.

### Task 3: Upper Body ready step

**Files:** `app/index.html`

- [ ] **Step 1: Legal pose: head identified, no knees.** Kai: the Upper Body pairing step must identify the head, because the robot's head pan and tilt come from it. Add to `POSE`: `LEFT_EYE: 2, RIGHT_EYE: 5` (MediaPipe pose landmark ids). Ears are not required, because turning the head hides one. Next to `isLegalSitOrStand`:

```js
    /** Upper Body: head (nose + both eyes), shoulders and hips in frame and upright. Knees not needed. */
    function isLegalUpperBody(pts) {
      if (!pts) return false;
      const need = [POSE.NOSE, POSE.LEFT_EYE, POSE.RIGHT_EYE,
        POSE.LEFT_SHOULDER, POSE.RIGHT_SHOULDER, POSE.LEFT_HIP, POSE.RIGHT_HIP];
      if (need.some((i) => !pts[i] || pts[i].vis < VIS_MIN)) return false;
      const ls = pts[POSE.LEFT_SHOULDER], rs = pts[POSE.RIGHT_SHOULDER];
      const lh = pts[POSE.LEFT_HIP], rh = pts[POSE.RIGHT_HIP];
      const shoulderW = Math.hypot(ls.x - rs.x, ls.y - rs.y);
      if (shoulderW < 12) return false;
      const torsoDx = (ls.x + rs.x) / 2 - (lh.x + rh.x) / 2;
      const torsoDy = (lh.y + rh.y) / 2 - (ls.y + rs.y) / 2;
      if (torsoDy < shoulderW * 0.22) return false; // not upright enough
      return Math.abs(Math.atan2(torsoDx, torsoDy)) <= (55 * Math.PI) / 180;
    }
```

The upright thresholds are copied from `isLegalSitOrStand`.

- [ ] **Step 2: Strings.**
  - en:
    - `raiseArmsPromptUpper: "Raise both elbows above your shoulders"`
    - `poseIllegalUpper: "Head not found!\nFace the camera; keep your head, shoulders and hips in frame"`
    - `"readyFlash-upper": "Start moving your head, arms and upper body!"`
  - zh:
    - `raiseArmsPromptUpper: "双肘抬过肩"`
    - `poseIllegalUpper: "未识别头部！\n请面向摄像头，让头部、双肩和臀部完整入镜"`
    - `"readyFlash-upper": "开始转头、动手臂和上身！"`
- [ ] **Step 3: Use them in `render()`.** In pass 1 (around line 6033), choose the options by mode:

```js
          const upper = trackMode === "upper";
          updateReadyGateState(st.readyGate, person.pts, now, {
            label: "P" + person.trackId,
            isLegal: upper ? isLegalUpperBody : isLegalSitOrStand,
            armedText: upper ? () => t("raiseArmsPromptUpper") : undefined,
            illegalText: upper ? () => t("poseIllegalUpper") : undefined,
            readyFlashText: () => t(upper ? "readyFlash-upper" : "readyFlash-body"),
            onHardReset: /* unchanged */,
          });
```

  - Swap `isLegalSitOrStand` for the same choice in the non-controller branch (line ~6043) and the `legal` line (~6071).
  - Use `poseIllegalUpper` in `statusHint` (~6161) when `upper`.
- [ ] **Step 3b: Draw the skeleton Upper Body uses.** In `render()` (around line 6079), when `upper`, draw only the upper-body part of the skeleton:
  - Connections: only those in `POSE_CONNECTIONS` whose two ends are both in `UPPER_BODY_POINTS = [NOSE, L/R_SHOULDER, L/R_ELBOW, L/R_WRIST, L/R_HIP]`. Add a nose → shoulder-midpoint segment for the head.
  - Joint dots: on `UPPER_BODY_POINTS`, with no ankles. Draw the head as a circle around the nose and eyes, so the player sees it was identified.
  - Skip the elbow/knee pitch-axis targets (`drawTorsoPitchAxis` and the four `targets` labels).
  - Count only elbows in the HUD (`kneeCount` stays 0).

  The imitation controller still gets `pts` as today. Only the drawing changes. The controller call sits inside the `if (center && legal)` block that also builds `targets` and `pitches`, so skip only the drawing calls, not the block.
- [ ] **Step 4: Help.** In the en and zh help text, in the ready-step table (lines ~1666, ~1875), add one row:
  - en: "Upper Body (Nybble): head, shoulders and hips in frame; raise both elbows above shoulders; no calibration."
  - zh: "上半身（Nybble）：头部、双肩和臀部入镜；双肘抬过肩；无需标定。"
- [ ] **Step 5:** Run the syntax check and the tests. Commit `Upper Body ready step: no knees, its own prompts`.

### Task 4: README

- [ ] Add one line on Stand in the controls part, and change the Upper Body section to "stand or sit with your head, shoulders and hips in view, raise both elbows above your shoulders, and wait for 3-2-1". Commit `docs: Stand button, Upper Body ready step`.

### Hardware check (Kai)

1. Nybble Q: press Stand while in Finger mode with your hands moving. The robot stands, and the hands prompt waits for the ready step again.
2. Classic Nybble: Stand works over USB and BLE.
3. Quaddle: does `kup` stand it up? If not, tell me what Quaddle's standing skill is called.
4. Upper Body: framed from the waist up (no knees), facing the camera, the head circle shows, and the prompt goes to "Raise both elbows", then 3-2-1, then control. Turning away, or covering your face, shows "Head not found".
5. Nybble Q gyro: after Stand, a push should not trigger `wkF`/`bkF` (gyro stays off).

## Not in scope

- Hiding the "Reset calib" button in Upper Body mode. It still restarts the ready step there.
- A custom standing pose per robot other than the firmware's `up` skill.
