# Finger Tracking: Hold the Standing Pose Until the Fingers Move — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At READY in Finger Tracking the robot stays in its standing pose; once a finger moves, it eases into main's normal mapping (standing ±25°) over 0.6 s instead of jumping there.

**Why:** On main, straight fingers at READY map to standing − 25° on every shoulder, so Bittle X drops at once (sent `0 5 5 5 5 30 30 30 30`). The one-way mapping that fixed this (`2026-12-24-finger-from-stand.md`) made Nybble Q and Bittle X lose balance and was dropped. Main's even swing walks well, so it stays; only the start changes.

**Architecture:** Two pure helpers in `app/robot-profiles.js`: `fingerMovedFrom(ref, angles, deg)` (any leg's angle moved at least `deg` from the READY angles) and `fingerEaseWeight(startAt, now, ms)` (0 before the first move, rising linearly to 1 over `ms`). `updateGaitControl` in `app/index.html` scales the Finger Tracking deltas by that weight, using a per-player `st.fingerEase = { ref, startAt }` that is cleared whenever the four trackers are not all ready (READY reset, hands lost). Finger Step and the body modes are untouched.

**Scope (Kai, 2026-12-24):** Nybble Q, classic Nybble, Bittle, Bittle X, Bittle X+Arm, via a profile flag `fingerReadyHold: true`. Quaddle is not included: it keeps main's behaviour.

**Constants:** `FINGER_EASE_MOVE_DEG = 8` (robot degrees, about a sixth of the ±25° range), `FINGER_EASE_MS = 600`.

---

### Task 1: Helpers

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Failing tests** (import both):

```js
test("fingerEaseWeight: 0 until the fingers move, then 0 → 1 over ms", () => {
  assert.equal(fingerEaseWeight(null, 5000, 600), 0);
  assert.equal(fingerEaseWeight(1000, 1000, 600), 0);
  assert.equal(fingerEaseWeight(1000, 1300, 600), 0.5);
  assert.equal(fingerEaseWeight(1000, 1600, 600), 1);
  assert.equal(fingerEaseWeight(1000, 9000, 600), 1);
});

test("fingerMovedFrom: any leg past the threshold counts", () => {
  const ref = [-25, -25, -25, -25];
  assert.equal(fingerMovedFrom(ref, [-20, -25, -25, -25], 8), false);
  assert.equal(fingerMovedFrom(ref, [-25, -25, -17, -25], 8), true);
  assert.equal(fingerMovedFrom(null, [0, 0, 0, 0], 8), false);
});

test("Finger Tracking at READY: Bittle X stays standing until a finger moves (round trip)", () => {
  const BX = ROBOT_PROFILES.bittleX;
  const straight = [-25, -25, -25, -25];
  const w = fingerEaseWeight(null, 0, 600);
  const pairs = decodeI(encodeCommand("I", jointPairs(BX, gaitValues(BX, straight.map((d) => d * w)))));
  assert.deepEqual(pairs, [0, 0, 8, 30, 9, 30, 10, 30, 11, 30, 12, 30, 13, 30, 14, 30, 15, 30]);
  const full = gaitValues(BX, straight.map((d) => d * fingerEaseWeight(0, 600, 600)));
  assert.deepEqual(full, [0, 5, 5, 5, 5, 30, 30, 30, 30]); // after the ease: main's mapping
});
```

- [ ] **Step 2:** `node --test tests/` → FAIL.
- [ ] **Step 3: Implement** after `gaitValues`:

```js
/** Finger Tracking start: true once any leg angle is at least deg away from the READY angles (ref). */
export function fingerMovedFrom(ref, angles, deg) {
  return !!ref && angles.some((a, i) => Math.abs(a - ref[i]) >= deg);
}

/** Finger Tracking start: 0 before the first finger move (startAt null), then linear 0 → 1 over ms. */
export function fingerEaseWeight(startAt, now, ms) {
  if (startAt == null) return 0;
  return Math.min(1, Math.max(0, (now - startAt) / ms));
}
```

  Add `fingerReadyHold: true, // Finger Tracking: stand at READY until a finger moves (fingerEaseWeight)` next to `gaitSigns` in `nybbleQ`, `nybble`, `bittle`, `bittleX` (`bittleXArm` inherits), and this test:

```js
test("fingerReadyHold: Nybble and Bittle robots, not Quaddle", () => {
  for (const id of ["nybbleQ", "nybble", "bittle", "bittleX", "bittleXArm"]) assert.equal(ROBOT_PROFILES[id].fingerReadyHold, true, id);
  assert.equal(ROBOT_PROFILES.quaddle.fingerReadyHold, undefined);
});
```

- [ ] **Step 4:** PASS (98 + 4 = 102).
- [ ] **Step 5: Commit** `fingerMovedFrom, fingerEaseWeight: Finger Tracking starts from standing`.

### Task 2: Use them

**Files:** `app/index.html`

- [ ] **Step 1:** Import both helpers. Next to `ANGLE_RANGE` add:

```js
    /** Finger Tracking start: hold the standing pose until a leg angle moves this far from READY, then ease in. */
    const FINGER_EASE_MOVE_DEG = 8;
    const FINGER_EASE_MS = 600;
```

- [ ] **Step 2:** `ensurePlayerState`: add `fingerEase: { ref: null, startAt: null },` to the new state, and `if (!st.fingerEase) st.fingerEase = { ref: null, startAt: null };` below the `fingerLiftStates` fallback.
- [ ] **Step 3:** Finger Tracking caller (`updateGaitControl(pitches, { … liftStates: st.fingerLiftStates, …`): add `ease: st.fingerEase,`.
- [ ] **Step 4:** In `updateGaitControl`:
  - In the `if (readyCount < 4)` early return, first clear: `if (opts && opts.ease) { opts.ease.ref = null; opts.ease.startAt = null; }`
  - Replace the `let values = liftMode ? … : gaitValues(activeProfile(), angles.map((v, i) => v - B_BASE[i]));` line with:

```js
      let deltas = angles.map((v, i) => v - B_BASE[i]);
      const ease = opts && opts.ease;
      if (ease && !liftMode && trackers[0].freeEnd === "flex" && activeProfile().fingerReadyHold) {
        // Finger Tracking start: standing pose until a finger moves, then ease into the mapping.
        if (!ease.ref) ease.ref = angles.slice();
        if (ease.startAt == null && fingerMovedFrom(ease.ref, angles, FINGER_EASE_MOVE_DEG)) ease.startAt = now;
        const w = fingerEaseWeight(ease.startAt, now, FINGER_EASE_MS);
        deltas = deltas.map((d) => d * w);
      }
      let values = liftMode ? fingerLiftValues(activeProfile(), lifts) : gaitValues(activeProfile(), deltas);
```

- [ ] **Step 5:** Syntax check (largest module script → scratchpad → `node --check`), tests green, page loads with no console errors (own tab).
- [ ] **Step 6: Commit** `Finger Tracking holds the standing pose at READY and eases in`.

### Task 3: Help and README

- [ ] **Step 1:** `helpModeFingerHtml` (7 languages): after the "To start, raise both hands…" item's last sentence add: "On the Nybble and Bittle robots, after READY the robot keeps standing until you move a finger, then eases into following your fingers." (translations below: prefix each with the same "On the Nybble and Bittle robots" in that language) Translations: zh「READY 后机器人保持站立，直到你动一下手指，然后平稳地开始跟随手指。」 zh-Hant「READY 後機器人保持站立，直到你動一下手指，然後平穩地開始跟隨手指。」 fr « Après READY, le robot reste debout jusqu’à ce que tu bouges un doigt, puis se met doucement à suivre tes doigts. » es «Después de READY, el robot sigue de pie hasta que muevas un dedo; luego empieza a seguir tus dedos con suavidad.» ja「READY のあとは指を動かすまでロボットは立ったままで、動かすとなめらかに指に合わせ始めます。」 ko「READY 뒤에는 손가락을 움직일 때까지 로봇이 서 있다가, 움직이면 부드럽게 손가락을 따라가기 시작해요.」
- [ ] **Step 2:** README "1. Finger Tracking", after the "To start" paragraph: "On the Nybble and Bittle robots, after READY the robot keeps standing until you move a finger, then eases into following your fingers."
- [ ] **Step 3: Commit** `Help and README: Finger Tracking starts from standing`.

## Verify on a robot (Kai)

1. Bittle X: READY with straight fingers → stays standing. Bend one finger → within about half a second the legs follow; walking feels like main.
2. Same on Nybble Q; walking unchanged from main once started.
3. Quaddle: unchanged from main (drops to b − 25 at READY as before).

## Amendment (2026-12-24, Bittle X test)

`FINGER_EASE_MOVE_DEG` 8 → 20: with 8, a still hand's drift (right back leg +8 after 2.5 s) started the ease and the robot crouched. The console now logs when the ease starts and each leg's change from READY.
