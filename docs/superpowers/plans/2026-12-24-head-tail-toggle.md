# Head/Tail Follow Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** One button, in both Finger modes, that turns head (and tail) following on or off: "Head & tail" on the Nybble family (profiles with `fingerTail`), "Head" on the Bittle family (`fingerHead` only).

**Architecture:** A pure function `headTailFollow(head, tail, on, profile)` in `app/robot-profiles.js` sits right before Mirror in the render path. Off: head → `null` (so `applyFingerHead` leaves the head joints at the gait values, i.e. centred) and tail → `0` (centred) when the profile has a tail; the robot holds that pose. Off also drops the Finger Tracking pairing rule that needs the head. The state persists in localStorage like Mirror. Mirror's button hides while follow is off (nothing to mirror).

**Tech Stack:** Plain ES modules, `node --test`, `app/i18n/*.json` (six languages).

---

## Files

- Modify: `app/robot-profiles.js`: `headTailFollow`; `helpSectionKeys` adds `helpHeadTailToggleHtml` where Mirror's note shows.
- Modify: `app/index.html`: button `btnHeadTail` after `btnMirror`; CSS shared with Mirror's off look; render path; `headRequired`; `refreshHeadTailButton()`; Mirror hidden when off.
- Modify: `app/i18n/{en,zh,fr,es,ja,ko}.json`: `headTailFollowBoth`, `headTailFollowHead`, `headTailFollowTitle`, `helpHeadTailToggleHtml`.
- Modify: `tests/robot-profiles.test.mjs`, `tests/help-sections.test.mjs`.
- Modify: `README.md`: one bullet next to Mirror.

## Task 1: `headTailFollow` (TDD)

- [ ] **Step 1: failing test** (`tests/robot-profiles.test.mjs`; import `headTailFollow`, `applyFingerHead`):

```js
test("headTailFollow: on → unchanged; off → head null (gait values, centred) and tail 0 only if the robot has a tail", () => {
  const head = { pan: 30, tilt: -10 };
  assert.deepEqual(headTailFollow(head, 25, true, NQ), { head, tail: 25 });
  assert.deepEqual(headTailFollow(head, 25, false, NQ), { head: null, tail: 0 });
  assert.deepEqual(headTailFollow(head, null, false, ROBOT_PROFILES.bittleX), { head: null, tail: null });
  // Off really centres the head: applyFingerHead with head null leaves the head joints at the given values.
  const vals = NQ.jointIds.map(() => 0);
  assert.deepEqual(applyFingerHead(NQ, vals, null), applyFingerHead(NQ, vals, { pan: null, tilt: null }));
});
```

- [ ] **Step 2:** `node --test tests/` → FAIL (not exported).
- [ ] **Step 3: implement:**

```js
/** Head/tail follow switch (both Finger modes). Off: head null (joints stay at the gait values, centred), tail 0 if the robot has one. */
export function headTailFollow(head, tail, on, profile) {
  if (on) return { head, tail };
  return { head: null, tail: profile && profile.fingerTail ? 0 : null };
}
```

- [ ] **Step 4:** tests pass.

## Task 2: Page

- [ ] Button after `btnMirror`: `<button type="button" id="btnHeadTail" hidden aria-pressed="true" data-i18n-title="headTailFollowTitle">🙂 Head & tail</button>`. CSS: add `#btnHeadTail` to the `[hidden]` rule and to the `aria-pressed="false"` rule Mirror uses (opacity 0.55, line-through).
- [ ] State: `const HEAD_TAIL_STORAGE_KEY = "pose2paw.headTailFollow"; let headTailFollowOn` (default true, read in try like Mirror).
- [ ] Render: wrap the Mirror call: `const follow = headTailFollow(fingerHeadAngles(st, now), fingerTailAngle(st, sample, now), headTailFollowOn, activeProfile()); const { head, tail } = mirrorHeadTail(follow.head, follow.tail, mirrorHeadTailOn);` (the filters still run, so turning follow back on doesn't jump from stale values).
- [ ] Pairing: `const headRequired = trackMode === "finger" && followHead && headTailFollowOn;` and `headHint`/`tailHint` empty when off.
- [ ] `refreshHeadTailButton()`: hidden unless `isFingerMode(trackMode) && (p.fingerHead || p.fingerTail)`; text `t(p.fingerTail ? "headTailFollowBoth" : "headTailFollowHead")`; `aria-pressed`. Click toggles, saves, console line "Head & tail follow: on/off" (or "Head follow"), calls `refreshMirrorButton()`. Call it wherever `refreshMirrorButton()` is called (mode change, profile change, startup) and in `applyI18n()`.
- [ ] `refreshMirrorButton()`: also hidden when `!headTailFollowOn`.
- [ ] Syntax check (extract module → `node --check`), `node --test tests/`.

## Task 3: Strings and Help

- en: `headTailFollowBoth` "🙂 Head & tail", `headTailFollowHead` "🙂 Head", `headTailFollowTitle` "On: the robot's head (and tail) follow you. Off: they stay centred.", `helpHeadTailToggleHtml` "<p><b>🙂 Head &amp; tail</b> (Bittle: <b>🙂 Head</b>) turns head and tail following on or off. Off: they stay centred, and Finger Tracking pairs on your hands alone.</p>".
- zh: "🙂 头和尾巴", "🙂 头", "开：机器人的头（和尾巴）跟随你。关：保持居中。", "<p><b>🙂 头和尾巴</b>（Bittle：<b>🙂 头</b>）开关头部和尾巴的跟随。关闭时它们保持居中，手指追踪只需识别双手即可配对。</p>".
- fr/es/ja/ko: translated, same tags.
- `helpSectionKeys`: push `helpHeadTailToggleHtml` right before `helpMirrorHtml` (same condition). Update the help tests' expected arrays and the key count (15 → 16).

## Task 4: README

- [ ] After the Mirror bullet: "**🙂 Head & tail** (Bittle family: **🙂 Head**) turns head and tail following off; they stay centred and Finger Tracking pairs on hands alone."

## Task 5: Check

- [ ] Browser (test tab): button shows in both Finger modes on Nybble Q as "Head & tail", on Bittle X as "Head", hidden on Quaddle and in Elbow & Knee / Body Follow; Mirror hides when off; state survives reload.
- [ ] Robot (Kai): off → head and tail centre and stay; legs still follow; Finger Tracking pairs without the head.

## Commit

`Finger modes: head & tail follow switch (Head on Bittle)`; plan committed first.

## Not in scope

- Separate head and tail switches.
- Freezing at the last position instead of centring.
