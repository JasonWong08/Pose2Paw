# Upper Body: port the whole of OpenCat-Imitation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upper Body mode behaves like the original OpenCat-Imitation (`opencat_imitation/control.py` and `imitation.py`, PetoiCamp/OpenCat-Imitation `main`). Nybble sits up on its back legs, its base stays put, and its head, front legs and spine follow the person's upper body.

**Branch:** `feature/upper-body-port`, stacked on `feature/stand-and-upper-ready` (1f57c6e). Worktree: `/Users/kaikai/projects/petoi codes/CamWalkingGame-upper-port`.

**Source read:** `control.py` (all 304 lines) and `imitation.py` (all 450 lines). Local copies are in the session scratchpad `dl/`.

---

## Original vs. today, item by item

| # | Original | Today | Plan |
|---|---|---|---|
| 1 | At start, `G`: gyro balance off (`control.py:89`) | Nybble Q `gb` on connect; classic Nybble sends nothing | Nybble Q: keep `gb`. Classic Nybble: send `G`, read the reply (`G` = now on, `g` = now off, `reaction.h:127-128`), and send `G` again if it is on |
| 2 | At start, the `K` skill `prepare` (`control.py:61-68`, 5 frames): stand → sit → sit up, last frame back shoulders −45, back knees −30, front shoulders −47, front knees 78, tail 100, head 0/−54 | **Missing.** Nybble stays standing on four legs, so moving the front legs makes it unstable | Send the same `prepare` bytes when Upper Body control starts, then hold the `I` stream while the robot sits up |
| 3 | `C` blue flash at the start of control (`control.py:101`) | Missing | Send `C 0 0 127 0 2` (E_RGB_ALL, E_EFFECT_FLASH). The firmware ignores it without the RGB module (unverified) |
| 4 | 3D landmarks x, y, z (BlazePose, `imitation.py:85-99`) | z set to 0 (`index.html` `updateImitationPoseControl`) | Use MediaPipe's z (normalized like x), scaled by video width, so the math gets x, y, z in the same units |
| 5 | Confidence threshold 0.5 (`--threshold`) | `VIS_MIN` 0.35 | 0.5 for Upper Body math and pairing |
| 6 | Per-angle 2° deadband: an angle updates only if it changed by more than 2° (`smallAngleThreshold`) | One-euro filter | The original deadband, no one-euro filter |
| 7 | Send only when the angle vector changed by a norm over 3 (`control_loop`) | Sends every frame that changes | The same gate |
| 8 | Video flipped left-right **before** pose detection (`imitation.py`, `cv2.flip(frame,1)`) | Detection on the unflipped video; the person's left drives the robot's left | Swap left and right landmarks before the math, which is the same as flipping first. **Inferred:** on a flipped frame the model labels your right arm "left", so your right arm drives the robot's left leg, like a mirror. Check on hardware |
| 9 | `mirror` flag, off (`control.py:9`) | — | Not ported (off) |
| 10 | Joint math: neck, shoulders `60 − …`, elbows `… − 75`, spine `/4` signed | Same (`robot-profiles.js:168-223`) | Unchanged |
| 11 | Nybble `I` output (−45 + neckV, back −45 ∓ spine, −30 ± spine/2) | Same | Unchanged. The back legs follow the spine, as in the original |
| 12 | Neck_v deadband bug: compares `neck_angles[0]` (pan) with `neck_v` (`control.py:186`) | Not applicable | **Decision:** fix it (compare tilt with tilt). Porting it would make tilt update only when pan moves |
| 13 | Pose model `heavy` by default (`--model`) | `pose_landmarker_lite` (bundled, 5.8 MB) | **Decision**, see below |
| 14 | First detected person only | Pairing: each controller person is paired to a robot | Keep the app's pairing (Kai's head-found pairing step) |
| 15 | No clamp | Clamp to the firmware's angle limits | Keep the clamp (the firmware limits the angles anyway) |
| 16 | Bittle constants | No Bittle profile | Not in scope (left for the Bittle X work) |

## Decisions (Kai, 2026-12-23)

- A: **lite** model first (Task 4 skipped for now).
- B: **fix** the neck_v bug.
- C: **copy the original's flip**: mirror x and swap the left/right labels before the math, which is what `cv2.flip(frame, 1)` before detection does.

## Options that were offered

- **A. Pose model (#13):**
  - The original uses `heavy` (most accurate, slowest).
  - Options:
    - (a) keep `lite` (bundled, fast);
    - (b) load MediaPipe `pose_landmarker_heavy` in Upper Body mode only (about 30 MB, from the bundle or Google's CDN; frame rate in Chrome unmeasured);
    - (c) `full` as the middle option.
  - My recommendation: (b) bundled, with a fallback to `lite` if it fails to load, because you asked for the whole port. The cost is a bigger download and a lower frame rate.
- **B. Neck_v bug (#12):** fix it (recommended), or port it as is.
- **C. Mirror (#8):** port the flip (recommended, it's what the original does), or keep "your left drives the robot's left".

## When the sit-up happens

- Each robot has `seated = false`.
- When that robot's controller reaches READY → CONTROLLING in Upper Body mode and `!seated`:
  1. (classic only) gyro off, as in #1;
  2. `prepare`;
  3. `C` flash;
  4. `seated = true`;
  5. hold `I` sends for `PREPARE_MS` (start at 2500 ms, unverified; tune on hardware).
- After that, the `I` stream starts from `prepare`'s last frame, not from balance.
- `seated = false` and `kup` on: Stand, leaving Upper Body mode, changing robot. On disconnect: `seated = false` only.
- Losing the person and pairing again doesn't sit up again, because the robot is still seated.

## Transport risk

`prepare` is 4 + 3 + 5 × 20 = 107 values, so the `K` frame is 109 bytes. Over Bluetooth it goes out in 20-byte writes.
- Both firmwares wait longer for `K` than for other tokens: ESP `bleUart.h:64` and classic `io.h:24`, with `SERIAL_TIMEOUT_LONG` 200 ms on ESP. So the frame should arrive whole.
- This is from reading the source, not tested. If it is cut ("Undefined token!" in the serial log), the fallback is to send the 4 frames as `I` frames with pauses between them.

---

### Task 1: Profile data and pure helpers

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Failing tests first:**
  - `encodeCommand("K", NQ.imitation.prepare)` decodes (int8, between `K` and `~`) to exactly the `control.py:61-68` array.
  - The last frame of `prepare` (frame 5, joints 8-15) equals `imitationValues(NQ, {neckH:0, neckV:-9, shoulderL:-47, shoulderR:-47, elbowL:78, elbowR:78, spine:0})` on the back legs (−45, −45, −30, −30).
  - `deadbandUpdate(prev, next, 2)` keeps `prev` for |Δ| ≤ 2 and takes `next` otherwise.
  - `changedEnough(prevVec, vec, 3)` is the L2 norm > 3.
  - `swapLeftRight(pts)` swaps the MediaPipe L/R pairs (eyes 1-6, ears 7/8, mouth 9/10, 11-32 pairs) and leaves the nose.
  - The Upper Body seed from `prepare`'s last frame.
- [ ] **Implement:**
  - `imitation.prepare` (the array, comment `control.py:61-68`) on `nybbleQ` and `nybble`;
  - `imitation.seed`, derived from `prepare`'s last frame;
  - `deadbandUpdate`, `changedEnough`, `swapLeftRight` (pure).
- [ ] Run `node --test tests/`, then commit.

### Task 2: Math input matches the original

**Files:** `app/index.html` (`updateImitationPoseControl`)

- [ ] Points as `[x·W, y·H, z·W]` from the normalized landmarks (z per MediaPipe: same scale as x). Visibility ≥ `IMITATION_VIS_MIN = 0.5`.
- [ ] Swap left and right per decision C, before reading the points.
- [ ] Replace the one-euro filters with `deadbandUpdate(…, 2)` per angle. Neck_v compares with neck_v, per decision B.
- [ ] Seed from `imitation.seed`.
- [ ] Send only when `changedEnough(lastSentVec, vec, 3)`.
- [ ] Syntax check, tests, commit.

### Task 3: Sit-up sequence

**Files:** `app/index.html`

- [ ] `seatedRobots: Set<robotId>`.
- [ ] `seatRobot(robotIds)` runs the steps in "When the sit-up happens": classic gyro check, `K` prepare, `C` flash, then hold `I` sends for `PREPARE_MS`.
  - Gyro check, classic only: send `G`, then `transport.waitForToken`. If the reply is `G`, send `G` again.
- [ ] Call it from the Upper Body controller on the first CONTROLLING frame for an unseated robot.
- [ ] `unseatRobots()`: on Stand, mode change away from Upper Body, robot change (send `kup`), and disconnect (no send).
- [ ] Console lines: `Upper Body: sitting up (prepare)`, `Sent prepare → ble`.
- [ ] Syntax check, tests, commit.

### Task 4: Pose model (per decision A)

- [ ] If (b) or (c): add the model file to `app/vendor/mediapipe/models/`, load it when Upper Body is selected (fallback `lite`), and log which model is running. Measure fps in the HUD.

### Task 5: Docs

- [ ] README Upper Body section: Nybble sits up first, and its back legs stay its base.
- [ ] The Help row, and the "Original vs. today" table moved into the README's porting notes.

### Hardware check (Kai)

1. Nybble Q over Bluetooth: at READY it sits up smoothly, with no "Undefined token!".
2. Then moving your arms moves its front legs, it doesn't tip, and the back legs only shift a little when you lean.
3. Classic Nybble: the gyro goes off (the serial log shows `g`), then it sits up.
4. Stand: it stands back up. Then pairing again sits it up again.
5. Mirror: raise your right arm. Which robot leg moves? (decision C)
6. The fps of the heavy model, if chosen.
