# Finger Tracking From the Standing Pose Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Finger Tracking on the Nybble and Bittle robots, a straight finger keeps its leg in the standing pose, and bending it swings that shoulder one way, up to 50°. Quaddle stays as it is.

**Why:** Today a straight finger maps to neutral − 25° on every robot. Quaddle was tuned for that, but on Bittle X all four shoulders drop from 30° to 5° the moment READY passes (sent `0 5 5 5 5 30 30 30 30`), so the robot crouches. Kai chose this fix (option 1), 2026-12-24.

**Architecture:** A profile flag `fingerFromStand: true` and a pure function `fingerFlexValues(profile, deltas, range)` in `app/robot-profiles.js`. With the flag, each delta (−range = straight … +range = full bend) is shifted by +range before `gaitValues`, so straight → 0 (neutral) and full bend → +2×range. Without the flag it is exactly `gaitValues`. `app/index.html` calls it in Finger Tracking only (trackers' `freeEnd === "flex"`). Bend direction stays the one used today (+); `gaitSigns` flips a leg if it is wrong on hardware.

**Tech Stack:** Vanilla ES modules, `node --test`.

---

## Files

- Modify: `app/robot-profiles.js`: flag on `nybbleQ`, `nybble`, `bittle`, `bittleX` (`bittleXArm` inherits by spread); new export `fingerFlexValues` after `gaitValues`.
- Modify: `app/index.html:4577-4579`: Finger Tracking calls `fingerFlexValues`.
- Modify: `tests/robot-profiles.test.mjs`: new tests.
- Modify: `app/i18n/{en,zh,zh-Hant,fr,es,ja,ko}.json`: `helpModeFingerHtml`, the sentence about the joint range.
- Modify: `README.md`: one sentence in "1. Finger Tracking".

## Expected values (computed from the profiles on main)

| Robot | Straight (deltas −25) | Full bend (deltas +25) |
|---|---|---|
| Bittle X (ids 0, 8–15) | `0 30 30 30 30 30 30 30 30` (= neutral) | `0 80 80 80 80 30 30 30 30` (80 = shoulder limit) |
| Nybble Q (ids 0, 1, 8–15) | `0 0 30 30 -30 -30 30 30 -30 -30` (= neutral) | `0 0 80 80 20 20 30 30 -30 -30` |
| Quaddle | unchanged: `gaitValues(Q, deltas)` | unchanged |

### Task 1: `fingerFlexValues` and the profile flag

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Write the failing tests.** Add `fingerFlexValues,` to the import list, then append:

```js
test("Finger Tracking: straight fingers hold the standing pose on Nybble and Bittle robots", () => {
  for (const id of ["nybbleQ", "nybble", "bittle", "bittleX", "bittleXArm"]) {
    const P = ROBOT_PROFILES[id];
    assert.equal(P.fingerFromStand, true, id);
    assert.deepEqual(fingerFlexValues(P, [-25, -25, -25, -25], 25), P.neutral, id);
  }
});

test("Finger Tracking: a full bend swings the shoulder 50° one way", () => {
  assert.deepEqual(fingerFlexValues(ROBOT_PROFILES.bittleX, [25, 25, 25, 25], 25), [0, 80, 80, 80, 80, 30, 30, 30, 30]);
  assert.deepEqual(fingerFlexValues(NQ, [25, 25, 25, 25], 25), [0, 0, 80, 80, 20, 20, 30, 30, -30, -30]);
});

test("Finger Tracking: Quaddle is unchanged", () => {
  assert.equal(Q.fingerFromStand, undefined);
  assert.deepEqual(fingerFlexValues(Q, [10, -10, 5, -5], 25), gaitValues(Q, [10, -10, 5, -5]));
});

test("Finger Tracking: Bittle X straight fingers round-trip as the standing pose", () => {
  const BX = ROBOT_PROFILES.bittleX;
  const pairs = decodeI(encodeCommand("I", jointPairs(BX, fingerFlexValues(BX, [-25, -25, -25, -25], 25))));
  assert.deepEqual(pairs, [0, 0, 8, 30, 9, 30, 10, 30, 11, 30, 12, 30, 13, 30, 14, 30, 15, 30]);
});
```

(Place them after `const NQ = ...` at line 128. Check `encodeCommand` and `jointPairs` are already imported; add them if not.)

- [ ] **Step 2: Run, expect FAIL** (`fingerFlexValues` is not exported).
  Run: `node --test tests/`

- [ ] **Step 3: Implement.** After `gaitValues` in `app/robot-profiles.js`:

```js
/**
 * Finger Tracking deltas → joint values. deltas as for gaitValues: −range = straight finger,
 * +range = full bend. Profiles with fingerFromStand (Nybble, Bittle): straight holds the
 * standing pose and a full bend adds 2×range, one way only. Others (Quaddle): gaitValues.
 */
export function fingerFlexValues(profile, deltas, range) {
  return gaitValues(profile, profile.fingerFromStand ? deltas.map((d) => d + range) : deltas);
}
```

Add to `nybbleQ`, `nybble`, `bittle` and `bittleX`, next to `gaitSigns`:

```js
    fingerFromStand: true, // Finger Tracking: straight finger = standing pose, bend swings up to 50° (fingerFlexValues)
```

- [ ] **Step 4: Run, expect PASS** (98 + 4 = 102 tests). Run: `node --test tests/`

- [ ] **Step 5: Commit** `Finger Tracking: straight fingers hold the standing pose on Nybble and Bittle robots`.

### Task 2: Use it in the app

**Files:** `app/index.html`

- [ ] **Step 1:** Add `fingerFlexValues,` to the import from `./robot-profiles.js` (next to `fingerLiftValues`, ~line 1629).
- [ ] **Step 2:** Replace lines 4577-4579:

```js
      const deltas = angles.map((v, i) => v - B_BASE[i]);
      let values = liftMode
        ? fingerLiftValues(activeProfile(), lifts)
        : trackers[0].freeEnd === "flex"
          ? fingerFlexValues(activeProfile(), deltas, ANGLE_RANGE)
          : gaitValues(activeProfile(), deltas);
```

- [ ] **Step 3: Syntax check:** extract the largest `<script type="module">` to the scratchpad and run `node --check` on it; `node --test tests/` still 102/102.
- [ ] **Step 4: Browser check** (tab in my group, http://127.0.0.1:8084/ from this worktree): pick Bittle X, no robot connected, raise both hands: the "not connected a=[…]" status shows `0,30,30,30,30,30,30,30,30` for straight fingers. No console errors. Restore the robot choice afterwards.
- [ ] **Step 5: Commit** `Finger Tracking uses fingerFlexValues`.

### Task 3: Help and README

**Files:** `app/i18n/*.json` (7), `README.md`

- [ ] **Step 1:** In `helpModeFingerHtml` (en), replace "A smaller reading sits at the negative limit; a larger one at the positive limit." with:

> On Quaddle, a smaller reading sits at the negative limit and a larger one at the positive limit. On the Nybble and Bittle robots, a straight finger keeps its leg in the standing pose, and bending it swings the leg up to 50°.

  Translate the same sentence into zh, zh-Hant, fr, es, ja, ko, replacing the matching sentence in each file. `node --test tests/` (i18n key test) stays green.
- [ ] **Step 2:** README, after "Each hand drives the legs on its own side.…": add "On Quaddle a straight finger sends its leg to one end of its range; on the Nybble and Bittle robots a straight finger keeps the leg where it stands, and bending it swings the leg up to 50°."
- [ ] **Step 3: Commit** `Help and README: Finger Tracking starts from the standing pose on Nybble and Bittle`.

## Not in scope

- Finger Step (`fingerLiftValues`): unchanged.
- Bend direction on hardware: kept as today; if a leg swings the wrong way, flip its `gaitSigns`.

## Verify on a robot (Kai)

- Bittle X: stays standing at READY with fingers straight; each finger bend moves its leg.
- Nybble Q: same; Kai has used Finger Tracking there, so the feel changes (range now starts at standing).

## Amendment (2026-12-24, approved by Kai)

The Nybble family's back legs bend toward the rear end; Bittle's bend toward the front (Kai). Matching the firmware's standing angles (Nybble back −30, Bittle back +30), `nybbleQ` and `nybble` get `gaitSigns: [1, 1, -1, -1]`, so a full bend takes the back shoulders −30 → −80 (the limit on both firmwares) instead of −30 → +20. Nybble Q full bend: `0 0 80 80 -80 -80 30 30 -30 -30`.
