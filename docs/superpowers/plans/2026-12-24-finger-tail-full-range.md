# Finger Tail: Full Thumb Range Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In both Finger modes, Nybble Q's tail swings both ways: left thumb fully tucked = full swing one way, fully out = full swing the other way, halfway = centred.

**Runs after:** `2026-12-24-two-finger-modes.md` (it adds the Mirror switch; this plan is measured and tested with Mirror **on**). That plan's Task 0 commits this file; there is no separate plan commit here.

**Why (hypothesis, from the code):** `tailFromThumb(cfg, spread, base)` centres the tail on the thumb angle captured at READY (`st.tailBase`). Kai, 2026-12-24: "The tail always moves to the right … I cannot move it to the left." Likely cause, not yet measured: the V sign used to get ready has the thumb tucked, so the base sits at one end of the thumb's range and the spread can only move one way. Task 1 checks this.

**Architecture:** Map a fixed, measured thumb interval `[thumbIn, thumbOut]` (tucked, out) from the profile linearly onto `[-range, +range]`, clamped. Direction comes from the order of the two values, so a thumb whose spread angle *falls* as it opens still works. The READY base and `gain` go away. A small output deadband (`deadband`, tail degrees) replaces the old thumb-degree deadzone so finger nudges in the middle of the range don't twitch the tail; clamping holds the ends.

**Tech Stack:** Plain ES modules, `node --test`.

---

## Files

- Modify: `app/robot-profiles.js` — Nybble Q `fingerTail`; `tailFromThumb`; new `validThumbRange`.
- Modify: `app/index.html` — `fingerTailAngle`, `resetPlayerCalibration`, debug HUD tail line.
- Modify: `tests/robot-profiles.test.mjs` — tail tests.
- Modify: `README.md` — "Good to know" bullet, `fingerTail` line in "Adding a robot".

## Task 1: Measure the thumb (Kai + Claude, browser, Mirror on)

- [ ] **Step 1:** Kai turns on the debug HUD in the 8082 tab (Mirror on), gets READY in Finger Tracking on Nybble Q, then holds the left thumb fully tucked ~3 s, then fully out ~3 s, then tucked again ~3 s.
- [ ] **Step 2:** Claude samples the HUD line `tail: … (thumb N°…)` from `document.body.innerText` every 200 ms and takes the median of each hold: `tucked1`, `out`, `tucked2`.
- [ ] **Step 3: Validate before use.** Accept only if `|out − tucked| ≥ 15°` (tucked = mean of the two tucked holds) and the two tucked holds agree within 8°. Otherwise repeat once; if it fails again, stop and report the numbers to Kai instead of guessing.
- [ ] **Step 4:** Set `thumbIn = tucked + 5·s`, `thumbOut = out − 5·s` with `s = sign(out − tucked)` (5° inside each end, so the ends saturate), rounded. Record the raw medians in the profile comment. This also tests the hypothesis above: if `tucked` ≈ the READY base Kai had, the one-sided tail is explained.

## Task 2: `tailFromThumb` maps the fixed range (TDD)

- [ ] **Step 1: Replace the old `tailFromThumb` test** (`tests/robot-profiles.test.mjs`, "inside the deadzone…") and add `validThumbRange` to the imports:

```js
test("tailFromThumb: thumbIn → −range, thumbOut → +range, midpoint → 0, clamped, × tailSign", () => {
  const cfg = { thumbIn: 20, thumbOut: 60, range: 60, tailSign: 1 };
  assert.equal(tailFromThumb(cfg, 40), 0);
  assert.equal(tailFromThumb(cfg, 20), -60);
  assert.equal(tailFromThumb(cfg, 60), 60);
  assert.equal(tailFromThumb(cfg, 0), -60); // past tucked: clamped
  assert.equal(tailFromThumb(cfg, 95), 60); // past out: clamped
  assert.ok(Math.abs(tailFromThumb(cfg, 50) - 30) < 1e-9); // linear
  assert.equal(tailFromThumb({ ...cfg, tailSign: -1 }, 60), -60);
  assert.equal(tailFromThumb(cfg, null), null);
  assert.equal(tailFromThumb(cfg, NaN), null);
});

test("tailFromThumb: a thumb whose spread falls as it opens (thumbIn > thumbOut) still maps tucked → −range", () => {
  const cfg = { thumbIn: 70, thumbOut: 30, range: 60, tailSign: 1 };
  assert.equal(tailFromThumb(cfg, 70), -60);
  assert.equal(tailFromThumb(cfg, 30), 60);
  assert.equal(tailFromThumb(cfg, 50), 0);
});

test("tailFromThumb: noisy samples at the ends stay at the ends", () => {
  const cfg = { thumbIn: 20, thumbOut: 60, range: 60, tailSign: 1 };
  for (const s of [14, 17, 19.5, 12]) assert.equal(tailFromThumb(cfg, s), -60);
  for (const s of [61, 66, 70]) assert.equal(tailFromThumb(cfg, s), 60);
});

test("validThumbRange: needs a positive width of at least 10° and finite numbers", () => {
  assert.equal(validThumbRange({ thumbIn: 20, thumbOut: 60 }), true);
  assert.equal(validThumbRange({ thumbIn: 60, thumbOut: 20 }), true);
  assert.equal(validThumbRange({ thumbIn: 40, thumbOut: 45 }), false);
  assert.equal(validThumbRange({ thumbIn: 40, thumbOut: 40 }), false);
  assert.equal(validThumbRange({ thumbIn: NaN, thumbOut: 40 }), false);
});

test("Nybble Q fingerTail has a valid thumb range and stays inside the tail joint's ±120°", () => {
  assert.ok(validThumbRange(TC));
  assert.ok(TC.range > 0 && TC.range <= 120);
});
```

- [ ] **Step 2:** `node --test tests/robot-profiles.test.mjs` → FAIL.
- [ ] **Step 3: Implement** in `app/robot-profiles.js`:

```js
/** A usable thumb interval: finite ends at least 10° apart (either order). */
export function validThumbRange(cfg) {
  return !!cfg && Number.isFinite(cfg.thumbIn) && Number.isFinite(cfg.thumbOut)
    && Math.abs(cfg.thumbOut - cfg.thumbIn) >= 10;
}

/** Tail angle from thumb spread: thumbIn (tucked) → −range, thumbOut (out) → +range, linear, clamped; × tailSign. */
export function tailFromThumb(cfg, spread) {
  if (spread == null || Number.isNaN(spread) || !validThumbRange(cfg)) return null;
  const t = Math.max(0, Math.min(1, (spread - cfg.thumbIn) / (cfg.thumbOut - cfg.thumbIn)));
  return cfg.tailSign * (t * 2 - 1) * cfg.range;
}
```

Nybble Q profile (numbers from Task 1; the ones below only if Task 1 cannot run, marked unverified):

```js
    // Finger mode: the left thumb swings the tail (joint 2, firmware ±120°). thumbIn/thumbOut: measured
    // 3D spread (thumbSpreadDeg) tucked / fully out, 5° inside each end (raw medians: …). deadband: tail
    // degrees the output must move before it changes (finger nudges). tailSign set with Mirror on.
    fingerTail: { joint: 2, thumbIn: 20, thumbOut: 60, range: 60, deadband: 4, tailSign: 1 },
```

- [ ] **Step 4:** `node --test tests/` → all pass.

## Task 3: Page uses the fixed range

- [ ] **Step 1:** `fingerTailAngle` (`app/index.html`): remove the `st.tailBase` line; compute `const raw = tailFromThumb(tc, spread)`; if `raw != null`, filter it (`TAIL_FILTER`), then apply the output deadband: `if (st.tailLast == null || Math.abs(f - st.tailLast) >= (tc.deadband || 0)) st.tailLast = f;`. Doc comment: "fixed thumb range from the profile; thumb lost → holds".
- [ ] **Step 2:** `resetPlayerCalibration`: remove `st.tailBase = null;`.
- [ ] **Step 3:** HUD line: replace `, centred ${st.tailBase…}°` with `` `, range ${tc.thumbIn}→${tc.thumbOut}°` `` (`tc = activeProfile().fingerTail`).
- [ ] **Step 4:** `grep -n tailBase app/index.html` → no hits. Extract the module script, `node --check` → OK. `node --test tests/` → all pass.

## Task 4: README

- [ ] **Step 1:** "Good to know": `Your head and thumb positions at READY count as straight ahead and tail centred.` → `Your head's tilt at READY counts as level. Tuck your left thumb in to swing the tail one way and spread it out for the other; halfway centres it.`
- [ ] **Step 2:** "Adding a robot": `fingerTail: { joint, gain, range, deadzone, tailSign }` → `fingerTail: { joint, thumbIn, thumbOut, range, deadband, tailSign }`.

## Task 5: Hardware check (Kai, Mirror on, then off)

- [ ] Hard-reload 8082, connect Nybble Q, Mirror **on**, get READY with the thumb tucked, in Finger Tracking.
- [ ] Thumb tucked → tail at one side; out → other side; halfway → near centre. With the thumb held tucked or fully out, moving only index/middle fingers does not move the tail.
- [ ] If the direction is not the one Kai wants with Mirror on, flip `tailSign` (with Mirror on only).
- [ ] Repeat in Finger Step; then Mirror off: the tail swings the other way in both modes.

## Commit

Tasks 2–4 together: `Finger tail: map the thumb's full range to the tail swing, not the READY thumb angle`.

## Not in scope

- Per-player thumb calibration (one measured range for everyone).
- Tail on other robots (only Nybble Q has `fingerTail`).

## Amendment: measurement and scope (2026-12-24, approved by Kai)

**Task 1 measured** (8084 tab, Nybble Q, Kai's left hand, HUD `thumb N°` sampled every 200 ms; medians):

| Run | Tucked | Out | Tucked after out |
|---|---|---|---|
| 1 | 18 | 62 (61 on a second out) | 32 |
| 2 | 21 | 66 (64 on a second out) | 35 |

The two tucked holds disagree by 14°, in both runs, the same way: a tuck right after "out" reads about 33°. Step 3's rule (agree within 8°) failed twice, so the numbers went to Kai; he approved **thumbIn 35, thumbOut 60**: every tucked reading (18–35°) is the full swing one way, out (62–66°) the full swing the other, about 47° centred.

**Scope:** classic Nybble too (it has Nybble Q's `fingerTail` since 1171c5a). Help text `helpFingerTailHtml` (7 languages) is updated with the README: it says the READY thumb is the centre.
