# Nybble: Upper Body mode, and fingers drive all four legs

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** For the Nybble family (Nybble Q, classic Nybble), add an **Upper Body** mode that runs the OpenCat-Imitation mapping, turn **Elbow & Knee** mode off, and make Finger mode drive the front and back legs.

**Architecture:** Each profile gets a `modes` list naming the tracking modes it allows; it replaces `poseMapping` and `bodyFollow`. The mode dial disables the buttons a profile doesn't list. `POSE_CONTROLLERS` is keyed by mode (`elbow` → stretch, `upper` → imitation). Finger mode keeps its 4 inputs. `gaitJoints` for the Nybble family becomes the 4 shoulders, and a new per-profile `gaitSigns` lets a reversed leg be flipped in data.

**Tech Stack:** Vanilla ES module in `app/index.html`, pure data/math in `app/robot-profiles.js`, `node --test tests/`.

**Branch:** `feature/nybble-modes`, stacked on `feature/nybble-classic` (d5f404b). Worktree: `/Users/kaikai/projects/petoi codes/CamWalkingGame-nybble-modes`.

---

## Decisions (Kai, 2026-12-23)

- The OpenCat-Imitation mode is named **Upper Body** (zh: 上半身追踪).
- Elbow & Knee mode is off for the Nybble family.
- Finger mode: left index → left-front shoulder (8), right index → right-front shoulder (9), right middle → right-back shoulder (10), left middle → left-back shoulder (11). Knees hold at balance.
- A per-leg direction setting (`gaitSigns`).

## Assumptions (stated, not confirmed)

- Upper Body is **Nybble-only**. Quaddle has no `imitation` constants, so it keeps Elbow & Knee, Finger and Body Follow, and its Upper Body button is disabled.
- Disallowed modes are shown **disabled** (greyed), the same way Body Follow already is for Nybble. They are not hidden.
- When the robot changes and the current mode isn't allowed, the app switches: Elbow & Knee ↔ Upper Body, otherwise Finger.
- All `gaitSigns` start at `+1`. Whether a back shoulder swings the wrong way is unverified until a hardware test.

## File structure

- Modify `app/robot-profiles.js`: `modes`, `gaitSigns`, new `gaitJoints`; remove `poseMapping`, `bodyFollow`; `gaitValues` applies signs; new `fallbackMode`.
- Modify `app/index.html`: Upper Body button and strings (en, zh); mode dial enable/disable from `modes`; `POSE_CONTROLLERS` keyed by mode; `setTrackMode` accepts `upper`; profile change calls `fallbackMode`.
- Modify `tests/robot-profiles.test.mjs`: schema test; Nybble finger tests; `fallbackMode` tests; sign test.
- Modify `README.md`: modes section, profile schema, FAQ line.

---

### Task 1: Profile data and pure helpers

**Files:**
- Modify: `app/robot-profiles.js`
- Test: `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Write the failing tests**

In the schema test (`every profile is self-consistent`), replace the `poseMapping` and `bodyFollow` asserts with:

```js
    assert.ok(p.modes.length > 0, `${p.id}: modes`);
    for (const m of p.modes) assert.ok(TRACK_MODES.includes(m), `${p.id}: mode ${m}`);
    if (p.modes.includes("upper")) {
      assert.ok(p.imitation, `${p.id}: imitation constants`);
      // imitationValues() and the neutral seed in updateImitationPoseControl() use this order.
      assert.deepEqual(p.jointIds, [0, 1, 8, 9, 10, 11, 12, 13, 14, 15], `${p.id}: imitation joint order`);
    }
    assert.equal(p.gaitSigns.length, 4, `${p.id}: 4 gait signs`);
    for (const s of p.gaitSigns) assert.ok(s === 1 || s === -1, `${p.id}: gait sign ±1`);
```

Replace the two Nybble finger tests (`... move the front legs from balance; the rest hold`) with:

```js
test("Nybble Q finger deltas move the four shoulders from balance; knees and head hold", () => {
  // [L-index, R-index, R-middle, L-middle] → shoulders 8, 9, 10, 11
  assert.deepEqual(gaitValues(NQ, [10, -10, 5, -5]), [0, 0, 40, 20, -25, -35, 30, 30, -30, -30]);
});
```

and the same for `NC` (classic Nybble), with the same expected array.

Add:

```js
test("gaitSigns flips one leg's swing", () => {
  const flipped = { ...NQ, gaitSigns: [1, 1, -1, 1] };
  assert.deepEqual(gaitValues(flipped, [10, -10, 5, -5]), [0, 0, 40, 20, -35, -35, 30, 30, -30, -30]);
});

test("Quaddle keeps its modes; the Nybble family has Upper Body and no Elbow & Knee", () => {
  assert.deepEqual(ROBOT_PROFILES.quaddle.modes, ["elbow", "finger", "eye"]);
  assert.deepEqual(NQ.modes, ["upper", "finger"]);
  assert.deepEqual(NC.modes, ["upper", "finger"]);
});

test("fallbackMode keeps an allowed mode and swaps the pose modes", () => {
  assert.equal(fallbackMode(NQ, "finger"), "finger");
  assert.equal(fallbackMode(NQ, "elbow"), "upper");
  assert.equal(fallbackMode(NQ, "eye"), "finger");
  assert.equal(fallbackMode(ROBOT_PROFILES.quaddle, "upper"), "elbow");
  assert.equal(fallbackMode(ROBOT_PROFILES.quaddle, "eye"), "eye");
});
```

Add `fallbackMode` and `TRACK_MODES` to the test file's import from `../app/robot-profiles.js`.

The Quaddle test `gaitValues(Q, [10, -10, 5, -5])` → `[15, -5, 30, 20]` must keep passing unchanged (signs all +1).

- [ ] **Step 2: Run and see them fail**

Run: `node --test tests/`
Expected: FAIL (`TRACK_MODES` / `fallbackMode` not exported; Nybble finger arrays differ).

- [ ] **Step 3: Implement**

In `app/robot-profiles.js`:

```js
/** Tracking modes. elbow = Elbow & Knee (stretch), upper = Upper Body (OpenCat-Imitation),
 *  finger = Finger, eye = Body Follow. Keep in step with POSE_CONTROLLERS in app/index.html. */
export const TRACK_MODES = ["elbow", "upper", "finger", "eye"];
```

Quaddle: remove `poseMapping` and `bodyFollow`; add `gaitSigns: [1, 1, 1, 1]` and `modes: ["elbow", "finger", "eye"]`.

Nybble Q and Nybble: remove `poseMapping` and `bodyFollow`; set

```js
    // finger: L-index → LF shoulder, R-index → RF, R-middle → RB, L-middle → LB. Knees hold.
    gaitJoints: [8, 9, 10, 11],
    gaitSigns: [1, 1, 1, 1], // flip one to -1 if that leg swings the wrong way (unverified on hardware)
    modes: ["upper", "finger"], // Upper Body = OpenCat-Imitation; no Elbow & Knee, no Body Follow
```

`gaitValues`:

```js
export function gaitValues(profile, deltas) {
  const v = profile.neutral.slice();
  profile.gaitJoints.forEach((id, k) => {
    v[profile.jointIds.indexOf(id)] += profile.gaitSigns[k] * deltas[k];
  });
  return clampToProfile(profile, v);
}
```

New:

```js
/** The mode to use on this profile: the current one if allowed, else the other pose mode, else the first. */
export function fallbackMode(profile, mode) {
  if (profile.modes.includes(mode)) return mode;
  const swap = { elbow: "upper", upper: "elbow" }[mode];
  if (swap && profile.modes.includes(swap)) return swap;
  return profile.modes.includes("finger") ? "finger" : profile.modes[0];
}
```

- [ ] **Step 4: Run tests**

Run: `node --test tests/`
Expected: all pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add app/robot-profiles.js tests/robot-profiles.test.mjs
git commit -m "Profiles: modes list, Nybble fingers drive the four shoulders, gaitSigns"
```

### Task 2: App wiring

**Files:**
- Modify: `app/index.html`

- [ ] **Step 1: Mode dial button** (after `modeElbow`, line ~1348):

```html
        <button type="button" class="mode-dial-btn" id="modeUpper" role="radio" aria-checked="false" data-i18n="modeUpper">Upper Body Tracking</button>
```

- [ ] **Step 2: Strings.** en: `modeUpper: "Upper Body Tracking"`. zh: `modeUpper: "上半身追踪"`. Fix the finger console line (`setTrackMode`) to `"Tracking mode: fingers (index→front legs, middle→back legs; straight→a_min)"` (already this text; it becomes true). Add the upper case: `"Tracking mode: upper body (OpenCat-Imitation: head, front legs, torso twist)"`.

- [ ] **Step 3: Imports.** Add `fallbackMode` to the `./robot-profiles.js` import.

- [ ] **Step 4: Controllers keyed by mode.** Rename the `POSE_CONTROLLERS` keys `stretch` → `elbow` and `imitation` → `upper`; update its doc comment to "keyed by trackMode". In `render()` (line ~6182) call `POSE_CONTROLLERS[trackMode]({ pts, pitches, st, ctl })`.

- [ ] **Step 5: `setTrackMode`** accepts `upper`, and keeps the profile's allowed modes:

```js
      const asked = ["finger", "eye", "elbow", "upper"].includes(mode) ? mode : "finger";
      const next = fallbackMode(activeProfile(), asked);
```

- [ ] **Step 6: `trackModeTitleKey`** returns `"modeUpper"` for `upper`.

- [ ] **Step 7: `applyTrackModeChrome`.** Add `["modeUpper", "upper"]` to the button list, and replace the Body Follow-only disable with:

```js
        btn.disabled = !activeProfile().modes.includes(mode);
```

inside the loop (remove the separate `eyeBtn.disabled` lines).

- [ ] **Step 8: Profile change.** In `setRobotProfile`, replace
`if (!activeProfile().bodyFollow && trackMode === "eye") setTrackMode("elbow");`
with `setTrackMode(fallbackMode(activeProfile(), trackMode));`, and call it whether or not the profile changed, so a saved Nybble profile at page load does not leave the page in a disallowed mode. (At load `trackMode` is `finger`, which every profile allows today.)

- [ ] **Step 9: Click handler.** `document.getElementById("modeUpper").addEventListener("click", () => setTrackMode("upper"));`

- [ ] **Step 10: Check.** Update the `trackMode` doc comment (line ~2367) to list all four modes. Run the syntax check (extract the module script, `node --check`), and `node --test tests/`.

- [ ] **Step 11: Commit**

```bash
git add app/index.html
git commit -m "Upper Body mode for the Nybble family; Elbow & Knee only where the profile allows it"
```

### Task 3: Docs

**Files:**
- Modify: `README.md`

- [ ] Add a "Upper Body Tracking (Nybble family)" section after "1. Elbow & Knee Tracking": head pan/tilt from nose and shoulders, front legs from the arms, back legs follow the torso twist; ported from OpenCat-Imitation.
- [ ] Profile schema (lines ~117-122): replace `poseMapping` and `bodyFollow` with `modes: ["elbow" | "upper" | "finger" | "eye", ...]`, add `gaitSigns: [±1 ×4]`.
- [ ] "Adding a robot" step 4: a new pose mapping is a new mode in `TRACK_MODES` and `POSE_CONTROLLERS`.
- [ ] FAQ (line ~137): Nybble Q and classic Nybble use Upper Body and Finger modes; in Finger mode index fingers move the front legs and middle fingers the back legs.
- [ ] Commit: `docs: Upper Body mode and Nybble finger mapping`.

### Hardware check (Kai)

1. Nybble Q, Finger mode: bend each finger alone; confirm the matching leg moves (L-index → left front, R-index → right front, R-middle → right back, L-middle → left back) and note any leg that swings the wrong way (flip its `gaitSigns`).
2. Diagonal pairs (L-index + R-middle, then R-index + L-middle): does it shuffle forward?
3. Upper Body mode behaves as Elbow & Knee did before on Nybble Q.
4. Quaddle: Elbow & Knee, Finger, Body Follow unchanged; Upper Body greyed.
5. Switch robot Quaddle → Nybble Q while in Elbow & Knee: the dial moves to Upper Body.

## Not in scope

- Knees from ring/pinky fingers.
- 3D landmarks, the original's `K` prepare skill and `C` LED commands.
- Bittle constants.
