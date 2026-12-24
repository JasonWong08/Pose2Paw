# Two Finger Modes + Head/Tail Mirror Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The mode dial offers both Finger modes side by side — **Finger Tracking** (Kai's: legs follow the finger bend smoothly) and **Finger Step** (guorui.zhou's `c63cdc9`: each leg lifts or lands) — each with its own head-follow behaviour, plus an on/off switch for head and tail mirroring.

**Architecture:** `c63cdc9` (he11bunny `feature/singlestep`) replaced Kai's smooth Finger mode with lift/land. It is merged into `feature/finger-head` (staged, uncommitted). This plan adds a fifth track mode, `"fingerStep"`. Every branch that means "hands, not body" uses `isFingerMode(trackMode)`; only the places where the two modes differ test `"finger"` or `"fingerStep"`:

| | Finger Tracking (`finger`) | Finger Step (`fingerStep`) |
|---|---|---|
| Legs | flex trackers, index 15–40°, middle 18–50° → b±25 | lift trackers, per-leg ranges, 40 % lifts / 35 % lands, 3 frames |
| Pairing | head required until CONTROLLING **on robots with `fingerHead`** (`!followHead \|\| controlling \|\| headSeen`, as at `HEAD`) | hands only |
| Head filter | `HEAD_FILTER` 1.5 / 0.5, no head-stage deadband | `HEAD_FILTER_STEP` 0.5 / 0.03 + 5° output deadband |

Both modes keep the shared send deadband (`ANGLE_SEND_MIN_DELTA`, every joint < 3° → not sent, `app/index.html:4697`). Shared by both: guorui's `tiltSign −1` head-nod fix, Bittle / Bittle X profiles, `applyFingerHead`, separate tail filter, the server's `Cache-Control: no-store`, and capability-dependent prompt hints (head hint only with `fingerHead`, tail hint only with `fingerTail`).

**Decisions (Kai, 2026-12-24):** two dial buttons; each mode's head behaviour as its author built it; keep the head-nod fix, Bittle / Bittle X and no-store; add a head/tail mirroring toggle; fix "hands lost" shown when only the head is missing (review finding 11 / Codex finding 7) in this round.

**Review:** Codex reviewed v1 of this plan (2026-12-24, 15 findings); all are folded in here.

**Tech Stack:** Plain ES modules in `app/`, one page `app/index.html`, `node --test`.

---

## Files

- Modify: `app/robot-profiles.js` — `TRACK_MODES`, profile `modes`, `fallbackMode`, new `isFingerMode`, new `mirrorHeadTail`.
- Modify: `app/index.html` — dial button, strings (en + zh), mode checks, tracker ends, per-mode head filter/pairing/prompts, illegal-state text, chart legend, debug header, mirror toggle.
- Modify: `tests/robot-profiles.test.mjs` — modes, `fallbackMode`, `isFingerMode`, `mirrorHeadTail`.
- Modify: `README.md` — modes table, the two Finger sections, mirror toggle, "Adding a robot", stale robot-support lines.

## Task 0: Commits before the work

- [ ] **Step 1:** Commit the staged merge as is (README conflicts resolved, keeping Kai's text): `Merge he11bunny/feature/singlestep (guorui.zhou c63cdc9): Finger lift/land, Bittle profiles, head nod fix`.
- [ ] **Step 2:** Commit this plan and `2026-12-24-finger-tail-full-range.md` together (the tail plan does not commit itself again).

## Task 1: Profiles know the new mode (TDD)

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Update the existing mode test** (`tests/robot-profiles.test.mjs:277-282`) to the new arrays:

```js
test("Quaddle keeps its modes; the Nybble and Bittle families have both Finger modes (Upper Body hidden)", () => {
  assert.deepEqual(Q.modes, ["elbow", "finger", "fingerStep", "eye"]);
  assert.deepEqual(NQ.modes, ["finger", "fingerStep"]);
  assert.deepEqual(NC.modes, ["finger", "fingerStep"]);
  assert.deepEqual(BT.modes, ["finger", "fingerStep"]);
  assert.deepEqual(BX.modes, ["finger", "fingerStep"]);
```

(keep the rest of that test's body), and check every other `modes` / `TRACK_MODES` / `fallbackMode` assertion in the file (`grep -n "modes\|TRACK_MODES\|fallbackMode" tests/robot-profiles.test.mjs`) and update any that list modes.

- [ ] **Step 2: New tests** (add `isFingerMode`, `mirrorHeadTail` to the import block at the top):

```js
test("fingerStep is a track mode, offered wherever finger is", () => {
  assert.ok(TRACK_MODES.includes("fingerStep"));
  for (const p of Object.values(ROBOT_PROFILES)) {
    assert.equal(p.modes.includes("fingerStep"), p.modes.includes("finger"), p.id);
  }
});

test("isFingerMode: finger and fingerStep only", () => {
  assert.equal(isFingerMode("finger"), true);
  assert.equal(isFingerMode("fingerStep"), true);
  for (const m of ["elbow", "upper", "eye", undefined]) assert.equal(isFingerMode(m), false);
});

test("fallbackMode keeps fingerStep and swaps the two finger modes when one is missing", () => {
  assert.equal(fallbackMode(ROBOT_PROFILES.nybbleQ, "fingerStep"), "fingerStep");
  assert.equal(fallbackMode({ modes: ["finger"] }, "fingerStep"), "finger");
  assert.equal(fallbackMode({ modes: ["fingerStep"] }, "finger"), "fingerStep");
});

test("mirrorHeadTail: on → unchanged; off → pan and tail negated once, tilt kept, nulls kept, input not mutated", () => {
  const head = { pan: 12, tilt: -7 };
  assert.deepEqual(mirrorHeadTail(head, 20, true), { head: { pan: 12, tilt: -7 }, tail: 20 });
  const off = mirrorHeadTail(head, 20, false);
  assert.deepEqual(off, { head: { pan: -12, tilt: -7 }, tail: -20 });
  assert.deepEqual(head, { pan: 12, tilt: -7 }); // cached value untouched
  assert.notEqual(off.head, head); // fresh object
  assert.deepEqual(mirrorHeadTail(null, null, false), { head: null, tail: null });
  assert.deepEqual(mirrorHeadTail({ pan: null, tilt: 3 }, undefined, false), { head: { pan: null, tilt: 3 }, tail: null });
});
```

- [ ] **Step 3:** `node --test tests/robot-profiles.test.mjs` → FAIL.
- [ ] **Step 4: Implement** in `app/robot-profiles.js`:

```js
export const TRACK_MODES = ["elbow", "upper", "finger", "fingerStep", "eye"];

/** Both Finger modes share hands, head and tail tracking; they differ in how fingers drive the legs. */
export function isFingerMode(mode) {
  return mode === "finger" || mode === "fingerStep";
}

export function fallbackMode(profile, mode) {
  if (profile.modes.includes(mode)) return mode;
  const swap = { elbow: "upper", upper: "elbow", finger: "fingerStep", fingerStep: "finger" }[mode];
  if (swap && profile.modes.includes(swap)) return swap;
  return profile.modes.includes("finger") ? "finger" : profile.modes[0];
}

/**
 * Head/tail as sent, given the Mirror switch. mirrored = true: unchanged (the robot moves like the
 * player's reflection). false: negate head pan (the whole filtered pan, roll term included) and the
 * tail; tilt is not a left/right mirror. Returns fresh values; null/undefined stay null.
 */
export function mirrorHeadTail(head, tail, mirrored) {
  const s = mirrored ? 1 : -1;
  const outHead = head ? { pan: head.pan == null ? null : s * head.pan, tilt: head.tilt } : null;
  const outTail = tail == null ? null : s * tail;
  return { head: outHead, tail: outTail };
}
```

Add `"fingerStep"` right after `"finger"` in every profile's `modes` (Quaddle, Nybble Q, Nybble, Bittle, Bittle X). Quaddle's lift targets stay marked unverified.

- [ ] **Step 5:** `node --test tests/` → all pass.

## Task 2: Dial button and mode plumbing

**File:** `app/index.html`

- [ ] **Step 1:** Dial (`app/index.html:1355`): after `modeFinger` add
  `<button type="button" class="mode-dial-btn" id="modeFingerStep" role="radio" aria-checked="false" data-i18n="modeFingerStep">Finger Step</button>`,
  and next to `modeFinger`'s click handler (`:8636`): `document.getElementById("modeFingerStep").addEventListener("click", () => setTrackMode("fingerStep"));`
- [ ] **Step 2:** Strings: en `modeFingerStep: "Finger Step"`, zh `modeFingerStep: "手指抬腿"`.
- [ ] **Step 3:** Import `isFingerMode`, `mirrorHeadTail`. `trackModeTitleKey`: `if (trackMode === "fingerStep") return "modeFingerStep";`. `applyTrackModeChrome`: add `["modeFingerStep", "fingerStep"]`; `const finger = isFingerMode(trackMode)`. `setTrackMode`: accepted list gets `"fingerStep"`; console message for it: `"Tracking mode: finger step (bend a finger down → its leg lifts forward; straighten → it lands)"`; the `noHands` text uses `isFingerMode`.
- [ ] **Step 4:** Replace every other `trackMode === "finger"` that means "hands, not body" (model choice `:8255`, camera start `:8071`, render dispatch `:8280`, coord text `:8503`, …) with `isFingerMode(trackMode)`. After: `grep -n 'trackMode === "finger"\|trackMode === "fingerStep"' app/index.html` lists only the per-mode places of Tasks 3–4 and the title key.
- [ ] **Step 5:** Clear head detection on switches: in `setTrackMode` (next to `playerStates.clear()`) and in `setRobotProfile` when `changed`, set `fingerHeadPts = null;` so a head seen in one mode (valid 500 ms, `FINGER_HEAD_STALE_MS`) cannot pair the next.
- [ ] **Step 6:** Hard-coded text: debug header `mode=finger` (`:6997`) → `` `mode=${trackMode}` ``; Reset message and `resetDone` (`:4166-4168`, strings `:1864`, `:2084`) in a Finger mode → `"Reset: finger calibration cleared"` / `resetDoneFinger: "Reset done"` (zh `"已重置"`); the startup "Gait map: … elbows→a_min …" line (`:8830`) only when `trackMode === "elbow"`.

## Task 3: Legs per mode

**File:** `app/index.html`

- [ ] **Step 1:** Tracker ends (`:4060`): `trackMode === "fingerStep" ? ["lift","lift","lift","lift"] : trackMode === "finger" ? ["flex","flex","flex","flex"] : JOINT_FREE_ENDS`.
- [ ] **Step 2:** Restore Kai's bands for the smooth mode (removed by the merge at `:2182`):

```js
    /** Finger Tracking: observed 3D finger-bend degrees that fill the robot's full ±ANGLE_RANGE. */
    const FINGER_INDEX_BEND = { min: 15, max: 40 };
    const FINGER_MIDDLE_BEND = { min: 18, max: 50 };
```

In the lock step: `freeEnd === "lift"` → guorui's `FINGER_BEND_RANGES` loop and console line; `freeEnd === "flex"` → `lockBand(index…)` on trackers 0, 1 and `lockBand(middle…)` on 2, 3, and the original line `Finger map P#…: index 15..40° and middle 18..50° → full b±25`.
- [ ] **Step 3:** Camera-start console line and debug HUD map lines per mode (Finger Tracking: Kai's `HEAD` lines; Finger Step: guorui's).
- [ ] **Step 4:** Chart legend. The chart's vertical axis is time and the horizontal axis is angle, ground (−R) at the centre (`:3452-3466`). Finger Tracking: restore `angleChartNoteCenterFinger: "center=−R (finger straight)"` / zh `"中线=−R（手指伸直）"`. Finger Step: new key `angleChartNoteCenterFingerStep: "center=ground · outer edge=lifted"` / zh `"中线=落地 · 外缘=抬腿"`.
- [ ] **Step 5:** Help dialog (en + zh): restore Kai's Finger Tracking bullets (3D bend, 15–40° / 18–50°, fill b±range) and add a **Finger Step** paragraph with guorui's bullets.

## Task 4: Head follow per mode, and the head-missing message

**File:** `app/index.html`

- [ ] **Step 1:** Filters:

```js
    /** Finger Tracking head smoothing (Kai): fast turns. */
    const HEAD_FILTER = { mincutoff: 1.5, beta: 0.5 };
    /** Finger Step head smoothing (guorui): steady at rest, plus an output deadband. */
    const HEAD_FILTER_STEP = { mincutoff: 0.5, beta: 0.03 };
    const HEAD_OUTPUT_DEADBAND_STEP = 5;
```

In `fingerHeadAngles`, create `st.headFilters` from `trackMode === "fingerStep" ? HEAD_FILTER_STEP : HEAD_FILTER`, and apply the output deadband only in `fingerStep`; in `finger`, `st.headLast` = the filtered angles directly. `setTrackMode` clears `playerStates`, so filters and lift states are rebuilt per mode.
- [ ] **Step 2:** Pairing `isLegal`: `finger` → exactly `HEAD`'s rule, `!!(s && s.legal) && (!followHead || st.readyGate.phase === READY_PHASE.CONTROLLING || headSeen)` (robots without `fingerHead`, e.g. Quaddle, pair on hands); `fingerStep` → `!!(s && s.legal)`.
- [ ] **Step 3:** Prompts, capability-dependent in both modes: base texts `peacePromptHead` / `readyFlash-finger-head` (guorui's shorter wording: fingers → legs only), plus `headHint` when the profile has `fingerHead` (`fingerHeadBoth` / `fingerHeadPan`) and `tailHint` when it has `fingerTail`. Finger Tracking additionally says the countdown waits for the head: new key `headNeededHint: "The countdown starts once your head is found"` / zh `"找到你的头部后开始倒计时"`, shown only in `finger` with `fingerHead`.
- [ ] **Step 4:** Head-missing message (review finding 11). The illegal branch (`:7108-7119`) always says hands are lost. Compute once per frame `const headMissing = trackMode === "finger" && followHead && sample.legal && !headSeen && st.readyGate.phase !== READY_PHASE.CONTROLLING;` and in that branch use `t(headMissing ? "headIllegalFinger" : handCount ? "handsIllegal" : "noHands")` for the HUD line, `"  send: held (" + (headMissing ? "head not found" : "hands lost") + ")"`, and `statControlEl`. Remove the dead head branch from `statusHint` inside `if (legal)` (`:7048-7050`).

## Task 5: Head/tail mirror toggle

**File:** `app/index.html`

- [ ] **Step 1:** Button after Stand (`:1365`): `<button type="button" id="btnMirror" aria-pressed="true" data-i18n="mirror" data-i18n-title="mirrorTitle">🪞 Mirror</button>`. CSS: `#btnMirror[aria-pressed="false"] { opacity: 0.55; text-decoration: line-through; }`. Strings: en `mirror: "🪞 Mirror"`, `mirrorTitle: "On: the robot's head and tail move like your reflection. Off: they turn the same way you do."`; zh `mirror: "🪞 镜像"`, `mirrorTitle: "开：机器人的头和尾巴像镜子里的你一样动。关：和你同方向转。"`.
- [ ] **Step 2:** State, guarded like the other preferences (`:2204-2208`):

```js
    const MIRROR_STORAGE_KEY = "pose2paw.mirrorHeadTail";
    let mirrorHeadTailOn = true;
    try { mirrorHeadTailOn = localStorage.getItem(MIRROR_STORAGE_KEY) !== "0"; } catch { /* ignore */ }
    function refreshMirrorButton() {
      const btn = document.getElementById("btnMirror");
      if (!btn) return;
      const p = activeProfile();
      btn.hidden = !(isFingerMode(trackMode) && (p.fingerHead || p.fingerTail));
      btn.setAttribute("aria-pressed", mirrorHeadTailOn ? "true" : "false");
    }
```

Call `refreshMirrorButton()` at start-up, in `applyTrackModeChrome`, and after a profile change. Click: toggle, save `"1"`/`"0"` inside `try`, `refreshMirrorButton()`, log `Mirror head & tail: on|off`.
- [ ] **Step 3:** Effect: where the render loop takes `head` and `tail` (`const head = fingerHeadAngles(…)`, `const tail = fingerTailAngle(…)`, `:7058-7059`), apply `({ head, tail } = mirrorHeadTail(head, tail, mirrorHeadTailOn))` once, before they go to the HUD and `updateGaitControl`. `st.headLast` / `st.tailLast` stay unmirrored.

## Task 6: README

- [ ] Modes table: add a **Finger Step** row (Quaddle legs, unverified; Nybble / Nybble Q legs and head; Bittle / Bittle X legs, head left/right).
- [ ] Section 3 Finger Tracking keeps Kai's text, reverting the two lines changed in the merge resolution ("the countdown waits until the app has found your head"; "Bend and straighten your fingers in rhythm…").
- [ ] New section **Finger Step**: lift/land, thresholds, per-leg ranges, head optional, steadier head.
- [ ] One bullet for **🪞 Mirror**; "Adding a robot" lists `"fingerStep"` in `modes`.
- [ ] Fix stale lines (`README.md:172`, `:188`, `:194`): Finger mode is no longer lift-only; classic Nybble now has head follow; Bittle / Bittle X are experimental (legs, head left/right, untested except Bittle X legs).

## Task 7: Checks

- [ ] `node --test tests/` → all pass. Extract the module script, `node --check` → OK.
- [ ] Browser (8082), no robot: both dial buttons appear and switch; Finger Tracking logs the 15..40° / 18..50° map, Finger Step the per-leg ranges; switching modes mid-READY restarts pairing; Mirror shows only in the two Finger modes, shows its off state, and survives a reload; Quaddle selected → Finger Tracking pairs on hands alone (no head prompt); no console errors.
- [ ] Hardware (Kai, Nybble Q over Bluetooth), with **Mirror on** first: smooth legs in Finger Tracking; lift/land in Finger Step; the countdown waits for the head only in Finger Tracking; with hands up and face hidden the screen says "Head not found"; then Mirror off flips the head turn and tail swing in both modes.

## Commits

1. Merge (Task 0, Step 1).  2. Both plans (Task 0, Step 2).  3. Tasks 1–6: `Two Finger modes on the dial: Finger Tracking (smooth) and Finger Step (lift/land); head/tail mirror switch`.

## Then

The tail full-range fix (`2026-12-24-finger-tail-full-range.md`) runs after this, in both Finger modes, measured with Mirror on.

## Unverified (treat as hypotheses until measured)

- Mirror semantics on the physical robot (which way "like your reflection" turns).
- Quaddle lift direction; classic Nybble / Bittle lift poses; head pan sign and gains.

## Not in scope

- Translating the new strings into fr/es/ja/ko (they move to `app/i18n/*.json` when this meets `feature/i18n`).
- Making Jason's PR #6 init commands and guorui's Bittle X `gb` agree.
