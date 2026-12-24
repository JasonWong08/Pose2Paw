# Finger Mode Head Follow (Nybble Q) + Hide Upper Body — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hide Upper Body mode (too unstable on hardware), and in Finger mode let Nybble Q's head (joints 0 pan, 1 tilt) follow the player's head while the fingers keep driving the four legs.

**Architecture:** Finger mode runs the hand model every frame (unchanged) and also runs the local lite pose model every 2nd frame to find the head (nose + both ears). A pure function in `robot-profiles.js` turns nose/ear positions into pan/tilt. Those two angles replace the neutral head values in the same `I` command finger mode already sends. Only profiles with a `fingerHead` block do this (Nybble Q first).

**Tech Stack:** Plain ES modules, MediaPipe Tasks Vision (already bundled), `node --test`.

**Branch:** `feature/finger-head`, stacked on `feature/upper-body-port`. Worktree `/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head`.

---

## Decisions (Kai to approve)

1. **Hide, don't delete, Upper Body.** Remove `"upper"` from the Nybble profiles' `modes` and hide the Upper Body button. The code stays for later. A saved "upper" choice falls back to Finger via `fallbackMode`.
2. **Head detection:** lite pose model (already bundled locally, no download), every 2nd frame, in Finger mode only. If several people are in view, use the one with the widest shoulders (closest).
3. **Head math (not the original's formula, which was too unstable here):**
   - Pan: where the nose sits between the two ears. `r = (nose.x − earMid.x) / (earDist / 2)`, about −1…1 → `pan = sign × r × 60°`.
   - Tilt: nose height relative to the ear line, `(nose.y − earMid.y) / earDist`, minus the value captured at READY (your natural pose = 0) → `tilt = sign × Δ × 120°`.
   - Smoothed with the app's existing 1€ filter, then clamped to the profile's joint limits.
   - Gains 60° / 120° and both signs are first guesses, tuned on hardware.
4. **Direction:** like a mirror — you turn to your left, the robot (facing you) turns to its right. One sign per axis in the profile, flip if wrong.
5. **When it moves:** only while finger control is enabled (after READY), same as the legs. Head lost → head holds its last angle; legs keep working.
6. **Classic Nybble:** not in this change (only Nybble Q was asked). Adding it later is one `fingerHead` line.

## Files

- Modify `app/robot-profiles.js`: Nybble `modes`; `fingerHead` block on `nybbleQ`; new `headFollowAngles()`.
- Modify `app/index.html`: hide `modeUpper`; `tick()` runs pose every 2nd frame in Finger mode; finger control writes head values; draw head marker; HUD line.
- Modify `tests/robot-profiles.test.mjs`.
- Modify `README.md`: Finger mode section (head follow), Upper Body marked hidden.

---

### Task 1: Hide Upper Body

- [ ] Test: `NQ.modes` and `NC.modes` equal `["finger"]`; `fallbackMode(NQ, "upper") === "finger"`.
- [ ] Run `node --test tests/` → FAIL.
- [ ] Set `modes: ["finger"]` on both Nybble profiles (comment: Upper Body hidden 2026-12-23, unstable on hardware; code kept). Add `hidden` to the `modeUpper` button.
- [ ] Tests pass, syntax check passes. Commit.

### Task 2: `headFollowAngles` (pure)

- [ ] Tests (written first):
  - nose exactly between ears, at baseline height → `{pan: 0, tilt: 0}`.
  - nose on the left-ear x → pan = `sign × 60` (clamped to limits).
  - nose lower than baseline by 0.1 × earDist → tilt = `sign × 12`.
  - missing ear or nose → `null`.
- [ ] Implement in `robot-profiles.js`:
  ```js
  export function headFollowAngles(cfg, nose, lEar, rEar, tiltBase = 0) {
    if (!nose || !lEar || !rEar) return null;
    const midX = (lEar.x + rEar.x) / 2, midY = (lEar.y + rEar.y) / 2;
    const d = Math.hypot(lEar.x - rEar.x, lEar.y - rEar.y);
    if (!d) return null;
    const r = (nose.x - midX) / (d / 2);
    const v = (nose.y - midY) / d - tiltBase;
    return { pan: cfg.panSign * r * cfg.panGain, tilt: cfg.tiltSign * v * cfg.tiltGain, rawTilt: v + tiltBase };
  }
  ```
  `nybbleQ.fingerHead = { panGain: 60, tiltGain: 120, panSign: 1, tiltSign: 1, visMin: 0.5 }` (signs unverified).
- [ ] Round-trip test through the real encoder: `gaitValues(NQ, deltas)` with `[0] = pan, [1] = tilt` → `encodeCommand("I", jointPairs(NQ, values))` → decoded pairs start `0, pan, 1, tilt`.
- [ ] Tests pass. Commit.

### Task 3: Run pose in Finger mode

- [ ] In `tick()`: when `fingerMode && activeProfile().fingerHead && poseLandmarker`, run `poseLandmarker.detectForVideo` every 2nd frame and keep the latest head (nose 0, ears 7/8, shoulders 11/12, visibility ≥ `visMin`) in `fingerHeadState`. Pick the pose with the widest shoulders.
- [ ] Syntax check. Commit.

### Task 4: Head angles into the finger `I` command

- [ ] In `updateGaitControl` (finger send path), after `gaitValues(...)`: if `fingerHead` and a head is known, set `values[0]`, `values[1]` from `headFollowAngles` → 1€ filter → `clampToProfile`. Head lost → reuse last head values.
- [ ] Capture `tiltBase` at the finger READY moment (latest `rawTilt`); reset on Reset / Stand.
- [ ] Draw a ring at the nose and a line between the ears on the overlay; HUD line `head pan/tilt`.
- [ ] Syntax check, tests pass. Commit.

### Task 5: Docs + hardware check

- [ ] README Finger mode: head follow on Nybble Q; Upper Body hidden.
- [ ] Kai tests on Nybble Q: turn left/right, look up/down, and fingers still drive legs. Tune gains/signs.

## Addendum (2026-12-23, after the first hardware test)

Turning and nodding worked. Kai asked that tilting the head toward a shoulder also move the robot's head (option 2: Nybble has no roll joint, so the ear-line tilt adds to pan, `rollGain` 1 → 1° of pan per 1° of tilt, baseline at READY). Pan and tilt are now measured in the ear line's frame, so a tilted head doesn't leak into the turn or the nod.

## Addendum 2 (2026-12-23): left thumb → tail (approved by Kai)

- Measure the spread of the hand labelled "left": angle between thumb (landmark 2 → 4) and index base (0 → 5), in the image plane.
- Spread at READY = tail centred. Tail = `tailSign × (spread − base) × 2`, clamped to ±60° (firmware allows ±120°). Gain and sign unverified.
- The tail (joint 2) rides as one extra pair in the same `I` command; `jointIds` is unchanged so the hidden Upper Body code keeps its joint order.
- Thumb lost → tail holds. Pairing doesn't wait for the thumb. Same quick 1€ filter as the head.
- Hints gain "Left thumb → tail" (en, zh). Nybble Q only (`fingerTail` on `nybbleQ`).
- Tests first: the spread math, the tail mapping, and an `I` command with `2, tail` decoded through the real encoder.
