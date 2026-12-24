# Contextual Help + Shared Connecting Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Help dialog shows one shared **Connect the robot** section (Bluetooth first, then USB, then Wi-Fi / Quick Connect), a short shared **Modes** note, and then only the help for the **current control mode** on the **current robot** (head, tail and Mirror notes only where that robot has them). English and Chinese have the same sections.

**Architecture:** The single `helpBodyHtml` string (en + zh) is split into small HTML strings, one per section (`helpConnectHtml`, `helpModeFingerHtml`, …). A new pure function `helpSectionKeys(mode, profile)` in `app/robot-profiles.js` returns the ordered list of keys for a mode and robot profile. `app/index.html` renders `#helpBody` as `keys.map(t).join("")` each time the dialog opens and on every `applyI18n()` (language switch). `#helpBody` loses its `data-i18n-html` attribute, so `applyI18n` no longer overwrites it. The dialog is modal (overlay), so the mode and robot cannot change while it is open; rendering on open is enough.

Section order for every mode: `helpConnectHtml` → `helpModesHtml` → the mode section → mode/robot extras.

| Mode (`trackMode`) | Mode section | Extras (only when the robot has the feature) |
|---|---|---|
| `elbow` | `helpModeElbowHtml` | `helpMultiPlayerHtml` |
| `upper` (hidden, no profile lists it) | `helpModeUpperHtml` | — |
| `finger` | `helpModeFingerHtml` | `helpFingerHeadWaitHtml` (fingerHead), `helpFingerHeadPanTiltHtml` or `helpFingerHeadPanHtml` (fingerHead, by `tiltJoint`), `helpFingerTailHtml` (fingerTail), `helpMirrorHtml` (fingerHead or fingerTail) |
| `fingerStep` | `helpModeFingerStepHtml` | same as `finger` minus `helpFingerHeadWaitHtml` (Finger Step pairs on hands alone) |
| `eye` | `helpModeEyeHtml` | — |

The Mirror rule is the same as `refreshMirrorButton()` (`isFingerMode(trackMode) && (p.fingerHead || p.fingerTail)`). The head-wait rule is the same as `headRequired = trackMode === "finger" && followHead` in `renderFingers()`.

**Tech Stack:** Plain ES modules in `app/`, one page `app/index.html`, `node --test`.

**Scope (Kai, 2026-12-24):** contextual help + the shared connection section only. No new UI, no behaviour change. Text is reused from the current `helpBodyHtml`, corrected where it disagrees with the code (see "Corrections" below).

**Merge note for `feature/i18n`:** that branch moves every string into `app/i18n/<lang>.json` (flat keys) and its `tests/i18n.test.mjs` requires **every** language file to have exactly the keys of `en.json`, no `\n` count changes, and only HTML tag types used by English. So:
- New keys are flat camelCase, no dots or dashes, one string each, no `\n`, no `{placeholders}`.
- They use only tags the old `helpBodyHtml` already used (`h4 p ol ul li b i code table thead tbody tr th td`).
- At merge time: delete `helpBodyHtml` from all six JSON files, add the 13 new keys to `en.json` and `zh.json` (copy from this branch), and to `fr/es/ja/ko.json` (translate, or copy English as a stop-gap). The new `tests/help-sections.test.mjs` key check reads `app/index.html`; on the i18n branch it must read `app/i18n/en.json` and `zh.json` instead (one-line change, noted in Task 1).
- Expect a conflict on `helpBodyHtml` in `en.json` (the i18n branch's copy predates the Finger Step / head text): resolve by deleting it.

---

## Files

- Create: `tests/help-sections.test.mjs` — `helpSectionKeys` cases + "every key exists in en and zh, `helpBodyHtml` is gone".
- Modify: `app/robot-profiles.js` — add `helpSectionKeys(mode, profile)` after `fallbackMode`.
- Modify: `app/index.html`
  - `#helpBody` markup (line ~1532): drop `data-i18n-html="helpBodyHtml"`.
  - import list (line ~1626): add `helpSectionKeys`.
  - English table: replace `helpBodyHtml` (lines ~1677–1761) with 13 keys.
  - Chinese table: replace `helpBodyHtml` (lines ~1914–1998) with the same 13 keys.
  - `applyI18n()` (line ~2141) and `showHelpDialog()` (line ~8789): call new `renderHelpBody()`.
- No README / design-doc change (no `.design-doc-path` in this repo; README does not describe the Help dialog).

## Verify commands (used in every task)

```bash
cd "/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head" && node --test tests/
```

Syntax check of the page's main module (largest `<script type="module">`):

```bash
cd "/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head" && node -e 'const fs=require("fs");const h=fs.readFileSync("app/index.html","utf8");const m=[...h.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(x=>x[1]).sort((a,b)=>b.length-a.length);fs.writeFileSync(process.argv[1],m[0]);' /private/tmp/claude-502/s/362368373083/scratchpad/page-f.mjs && node --check /private/tmp/claude-502/s/362368373083/scratchpad/page-f.mjs && echo SYNTAX_OK
```

Baseline before Task 1: `node --test tests/` → 77 pass; syntax check → `SYNTAX_OK` (both checked 2026-12-24).

---

## Task 0: Commit this plan

- [ ] **Step 1:** `git -C "/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head" add docs/superpowers/plans/2026-12-24-contextual-help.md && git -C "/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head" commit -m "docs: plan for contextual help"` (first commit of this work, per CLAUDE.md Spec Gate; only after Kai approves the plan).

---

## Task 1: Failing tests for `helpSectionKeys`

**Files:** Create `tests/help-sections.test.mjs`

- [ ] **Step 1: Write the test file**

```js
// tests/help-sections.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ROBOT_PROFILES as P, TRACK_MODES, helpSectionKeys } from "../app/robot-profiles.js";

const C = ["helpConnectHtml", "helpModesHtml"];

test("helpSectionKeys: Connecting and Modes first, then the body modes", () => {
  assert.deepEqual(helpSectionKeys("elbow", P.quaddle), [...C, "helpModeElbowHtml", "helpMultiPlayerHtml"]);
  assert.deepEqual(helpSectionKeys("eye", P.quaddle), [...C, "helpModeEyeHtml"]);
  assert.deepEqual(helpSectionKeys("upper", P.nybbleQ), [...C, "helpModeUpperHtml"]);
});

test("helpSectionKeys: Finger modes add head / tail / Mirror only where the robot has them", () => {
  // Quaddle: no fingerHead, no fingerTail → no extras, no Mirror (button hidden too).
  assert.deepEqual(helpSectionKeys("finger", P.quaddle), [...C, "helpModeFingerHtml"]);
  assert.deepEqual(helpSectionKeys("fingerStep", P.quaddle), [...C, "helpModeFingerStepHtml"]);
  // Nybble Q: pan + tilt head, thumb tail.
  assert.deepEqual(helpSectionKeys("finger", P.nybbleQ), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpMirrorHtml",
  ]);
  // Finger Step pairs on hands alone: no head-wait note.
  assert.deepEqual(helpSectionKeys("fingerStep", P.nybbleQ), [
    ...C, "helpModeFingerStepHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpMirrorHtml",
  ]);
  // Classic Nybble: pan + tilt head, no tail.
  assert.deepEqual(helpSectionKeys("finger", P.nybble), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanTiltHtml", "helpMirrorHtml",
  ]);
  // Bittle / Bittle X: pan only.
  assert.deepEqual(helpSectionKeys("fingerStep", P.bittle), [...C, "helpModeFingerStepHtml", "helpFingerHeadPanHtml", "helpMirrorHtml"]);
  assert.deepEqual(helpSectionKeys("finger", P.bittleX), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanHtml", "helpMirrorHtml",
  ]);
});

test("helpSectionKeys: unknown mode → only the shared sections", () => {
  assert.deepEqual(helpSectionKeys("nope", P.quaddle), C);
});

// Round trip through the real consumer's table: t(key) in app/index.html reads I18N.en / I18N.zh.
// On feature/i18n, read app/i18n/en.json and zh.json instead and assert `key in table`.
test("every help key is defined in both the English and the Chinese table; helpBodyHtml is gone", () => {
  const html = fs.readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  const keys = new Set();
  for (const p of Object.values(P)) for (const m of TRACK_MODES) for (const k of helpSectionKeys(m, p)) keys.add(k);
  assert.equal(keys.size, 13);
  for (const k of keys) {
    const n = (html.match(new RegExp(`^\\s+${k}:`, "gm")) || []).length;
    assert.equal(n, 2, `${k} defined ${n}× (want en + zh)`);
  }
  assert.ok(!/\bhelpBodyHtml\b/.test(html), "helpBodyHtml still referenced");
});
```

- [ ] **Step 2: Run, expect failure**

Run: `node --test tests/`
Expected: `tests/help-sections.test.mjs` fails to load with `SyntaxError: The requested module '../app/robot-profiles.js' does not provide an export named 'helpSectionKeys'`; the other 77 tests still pass.

---

## Task 2: `helpSectionKeys` in `app/robot-profiles.js`

**Files:** Modify `app/robot-profiles.js` (insert directly after the closing `}` of `fallbackMode`, before the `/** Gait output → joint values …` comment).

- [ ] **Step 1: Add the function**

```js
/**
 * Help dialog sections (i18n keys, in order) for this mode on this robot: the shared Connect and
 * Modes sections, then the mode's own section, then head / tail / Mirror notes only where the
 * profile has them. Rules match refreshMirrorButton() and renderFingers()'s headRequired in app/index.html.
 */
export function helpSectionKeys(mode, profile) {
  const keys = ["helpConnectHtml", "helpModesHtml"];
  const modeKey = {
    elbow: "helpModeElbowHtml",
    upper: "helpModeUpperHtml",
    finger: "helpModeFingerHtml",
    fingerStep: "helpModeFingerStepHtml",
    eye: "helpModeEyeHtml",
  }[mode];
  if (!modeKey) return keys;
  keys.push(modeKey);
  if (isFingerMode(mode)) {
    const head = profile && profile.fingerHead;
    const tail = profile && profile.fingerTail;
    if (head && mode === "finger") keys.push("helpFingerHeadWaitHtml");
    if (head) keys.push(head.tiltJoint != null ? "helpFingerHeadPanTiltHtml" : "helpFingerHeadPanHtml");
    if (tail) keys.push("helpFingerTailHtml");
    if (head || tail) keys.push("helpMirrorHtml");
  }
  if (mode === "elbow") keys.push("helpMultiPlayerHtml");
  return keys;
}
```

- [ ] **Step 2: Run tests**

Run: `node --test tests/`
Expected: 80 pass, 1 fail — only "every help key is defined in both …" fails (keys not in `app/index.html` yet).

- [ ] **Step 3: Commit** — `git add app/robot-profiles.js tests/help-sections.test.mjs && git commit -m "Add helpSectionKeys: help sections per mode and robot"`

---

## Task 3: English strings

**Files:** Modify `app/index.html`, English table (`I18N.en`).

- [ ] **Step 1:** Replace everything from the line `        helpBodyHtml:` (line ~1677) through the line `          "</ol>",` that sits just before `        reset: "Reset",` (line ~1761) with:

```js
        helpConnectHtml:
          "<h4>Connect the robot</h4>" +
          "<p>Use Chrome. Try these in order:</p>" +
          "<ol>" +
          "<li><b>Bluetooth (recommended)</b> — click <b>Bluetooth</b> in the top bar. Chrome lists nearby Petoi robots (names starting with Bittle, Nybble, Quaddle, Petoi or Mini); no system pairing is needed. Live joint commands are quicker over Bluetooth than over Wi-Fi. Click <b>Bluetooth</b> again to disconnect. Classic Nybble (NyBoard): pick the dongle named like <i>PetoiBLE-3671</i>.</li>" +
          "<li><b>USB cable</b> — plug the robot in and click <b>🔌 Connect</b> in the <b>Serial Monitor</b> (diagnostic panel on the right; Web Serial, 115200). The serial link also sets up Wi-Fi (next step) and shows the robot’s replies; you can type commands there.</li>" +
          "<li><b>Wi-Fi</b> — type the robot’s IP in the <b>Robot IP</b> box and click <b>Quick Connect</b>. Quick Connect also tries IPs used before; with USB connected it asks the robot for its IP. If nothing connects, the <b>WiFi Connect</b> dialog opens: <b>Connect IP</b> uses a known address; <b>Query IP</b> (needs USB) asks the robot; <b>Connect WiFi</b> (needs USB) sends the network name and password, then connects when the robot reports its IP. Disconnect Bluetooth first: Wi-Fi is blocked while Bluetooth is connected.</li>" +
          "</ol>" +
          "<ul>" +
          "<li>The robot model is detected over Bluetooth or USB. Over Wi-Fi, pick it in the <b>Robot</b> menu.</li>" +
          "<li>IPs used before are saved and reconnect when the page reloads. Under the IP box, <b>Connected</b> lists the robots online; click × on one to disconnect and forget it.</li>" +
          "</ul>",
        helpModesHtml:
          "<h4>Modes</h4>" +
          "<p>The dial at the top left picks the mode; this help shows the current one. <b>Elbow &amp; Knee Tracking</b> and <b>Body Follow</b> work on Quaddle only; <b>Finger Tracking</b> and <b>Finger Step</b> work on every robot. Modes the selected robot cannot use are greyed out.</p>",
        helpModeElbowHtml:
          "<h4>Elbow &amp; Knee Tracking</h4>" +
          "<p>Your elbows and knees drive the robot’s legs. Keep your full body in frame, then follow the on-screen prompts:</p>" +
          "<table><thead><tr><th>You see</th><th>Do this</th></tr></thead><tbody>" +
          "<tr><td><b>Invalid pose!</b></td><td>Stand or sit; keep both elbows and knees fully in frame</td></tr>" +
          "<tr><td><b>Fully extend arms and legs, raise elbows above shoulders</b></td><td>Stretch out, elbows above the shoulders</td></tr>" +
          "<tr><td><b>Keep your pose steady 3 → 2 → 1</b></td><td>Hold the stretch (elbows above shoulders)</td></tr>" +
          "<tr><td><b>Start moving your arms and legs!</b></td><td>Control starts; you may lower your arms</td></tr>" +
          "</tbody></table>" +
          "<ul>" +
          "<li>If you drop your arms during the countdown, preparation restarts.</li>" +
          "<li>An invalid pose or leaving the frame for about <b>5 seconds</b> restarts preparation. During that wait <b>no joint commands are sent</b>.</li>" +
          "<li>When the countdown ends, the stretch locks calibration: average elbow pitch → shoulder <b>min</b> angle; average knee pitch → hip <b>max</b> angle. The other end is a <b>fixed</b> pitch span (not expanded later).</li>" +
          "<li>Limb command uses <b>sagittal pitch</b> from MediaPipe 3D world landmarks (body frame: up = hip→shoulder, forward = chest). 0° = hanging / extended down; 180° = straight up. This is not the 2D drop to a screen-horizontal line, so camera perspective and body yaw affect it much less.</li>" +
          "<li>The yellow axis is the torso-down direction (pitch 0°), through approximate <b>navel</b> height.</li>" +
          "<li>Joint angles are 1€-filtered for smoothness while keeping fast direction changes.</li>" +
          "<li><b>Reset</b> clears the stretch calibration and restarts the ready step. <b>🧍 Stand</b> puts the robot back in its standing pose; get ready again to resume.</li>" +
          "</ul>",
        helpModeUpperHtml:
          "<h4>Upper Body Tracking</h4>" +
          "<ul>" +
          "<li>Keep your head, shoulders and hips in frame (knees not needed). <b>Head not found!</b> means face the camera.</li>" +
          "<li>Raise both elbows above your shoulders to start; no calibration.</li>" +
          "</ul>",
        helpModeFingerHtml:
          "<h4>Finger Tracking</h4>" +
          "<p>Both hands’ index and middle fingers drive the legs; each leg follows its finger smoothly.</p>" +
          "<ul>" +
          "<li><b>Index</b> → front legs; <b>middle</b> → back legs. Your left/right hand maps to the left/right legs.</li>" +
          "<li>To start, raise <b>both</b> hands, palms to the camera, with the index and middle fingers visible and pointing generally upward (they do not have to be straight). Hold them through the countdown.</li>" +
          "<li>The command uses the finger’s <b>3D bend</b> (MediaPipe world landmarks: knuckle + PIP + DIP), not the angle projected on the camera image. Index <b>15°–40°</b> and middle <b>18°–50°</b> each fill the full joint range (b±range). A smaller reading sits at the negative limit; a larger one at the positive limit.</li>" +
          "<li>Dropping the hands or turning the fingers away from upward during the countdown restarts preparation. Losing the hands for about <b>2 seconds</b> restarts preparation, and <b>no joint commands</b> are sent during that wait.</li>" +
          "<li><b>🧍 Stand</b> puts the robot back in its standing pose; get ready again to resume.</li>" +
          "</ul>",
        helpModeFingerStepHtml:
          "<h4>Finger Step</h4>" +
          "<p>The same hands as Finger Tracking, but each leg is either up or down.</p>" +
          "<ul>" +
          "<li><b>Index</b> → front legs; <b>middle</b> → back legs. Your left/right hand maps to the left/right legs.</li>" +
          "<li>Bending a finger down (≥ 40% of its range) for 3 frames → that leg <b>lifts forward to its highest pose</b>; straightening it (≤ 35% of its range) for 3 frames → it <b>lands back on the ground</b> (neutral). Between the thresholds the leg keeps its current state. Ranges LF/RF/RB/LB: <b>15–63° / 6–73° / 14–75° / 22–72°</b>.</li>" +
          "<li>To start, raise both hands with the index and middle fingers pointing up and hold them through the countdown. Hands alone are enough; on robots with a head, the head follows once it is seen, with steadier smoothing.</li>" +
          "<li>Losing the hands for about <b>2 seconds</b> restarts preparation, and <b>no joint commands</b> are sent during that wait.</li>" +
          "<li><b>🧍 Stand</b> puts the robot back in its standing pose; get ready again to resume.</li>" +
          "</ul>",
        helpFingerHeadWaitHtml:
          "<p>This robot has a head, so the countdown also waits until your head is found. <b>Head not found!</b> means face the camera and keep your head and both hands in frame. Once control starts the hands are enough; if your head is lost, the robot’s head holds its last angle.</p>",
        helpFingerHeadPanTiltHtml:
          "<p><b>Head follow:</b> face the camera with both ears visible. Turn your head left/right and nod up/down; the robot’s head follows both ways.</p>",
        helpFingerHeadPanHtml:
          "<p><b>Head follow:</b> face the camera with both ears visible. Turn your head left/right; the robot’s head turns left/right only (it has no up/down head joint).</p>",
        helpFingerTailHtml:
          "<p><b>Tail:</b> your <b>left thumb</b> (highlighted and labelled <i>tail</i> on screen) swings the tail. Move the thumb away from or toward your hand; where it sits when control starts is the centre. Small thumb movements are ignored, so moving the other fingers does not wag the tail.</p>",
        helpMirrorHtml:
          "<p><b>🪞 Mirror</b> (top bar): on — the head and tail move like your reflection; off — they turn the same way you do. Up/down nods are not mirrored. The choice is remembered in this browser.</p>",
        helpModeEyeHtml:
          "<h4>Body Follow</h4>" +
          "<p>The robot responds to where your body is: its eyes look at you, it <b>leans toward you</b>, and if stepping is enabled it <b>walks toward or away from you</b>. There is no countdown.</p>" +
          "<ul>" +
          "<li>Your <b>torso position</b> in the frame aims the eyes, not the direction your head is turned. Step left and the eyes follow you. It falls back to your head if your shoulders are not visible.</li>" +
          "<li><b>Stepping</b> is off until you press <b>🚶 Step</b> in the top bar, and it resets to off on every page reload. Walk toward the camera and the robot takes a few steps toward you; back away and it steps back. <b>Put a barrier at the table edge before enabling it.</b> <b>🧍 Stand</b> turns stepping off and puts the robot in its standing pose.</li>" +
          "<li>It cannot lean and walk at the same time (the firmware only leans while standing still), so it alternates: leaning while you hold still, stepping when you move.</li>" +
          "<li>The lean and the gaze are <b>the same signal</b>: the firmware turns eye direction into leg angles, so you cannot have one without the other. <code>EYE_TUNE.gain</code> in the browser console scales both together (lower = subtler eyes and a smaller lean).</li>" +
          "<li>With two people it looks at the <b>nearest</b> one (largest apparent head). It will not flip between them unless the other is clearly closer for half a second.</li>" +
          "<li>Walk out of frame and the pupils recentre after about <b>0.4 s</b>, handing the eyes back to the robot’s own idle behaviour.</li>" +
          "<li><b>Keep the robot level.</b> The gaze is added on top of the robot’s tilt sensor, so a tilted robot aims off-target. Tilt it and you will see the eyes move on their own.</li>" +
          "<li><b>Needs current firmware.</b> Pre-demo check: send <code>ve</code> then <code>bytes:[74,114,40,0,126]</code> in the serial box. If the pupils do not move, the firmware is too old for this mode and nothing else here will work.</li>" +
          "<li><b>Privacy:</b> camera frames are processed in this page only. No image, landmark or face data is stored, logged or sent anywhere.</li>" +
          "</ul>",
        helpMultiPlayerHtml:
          "<h4>Two players / two robots (max 2 people)</h4>" +
          "<ul>" +
          "<li><b>1 person</b> ready → that person controls <b>all</b> connected robots in sync.</li>" +
          "<li><b>2 people, 1 robot</b> → the first-recognized person controls it.</li>" +
          "<li><b>2 people, 2 robots</b> → the screen splits into 2 columns; each person readies and controls independently (left→right ↔ connect order). One invalid pose does not block the other.</li>" +
          "<li>An invalid / missing pose for about <b>5 seconds</b> restarts that person’s preparation only (and holds that person’s sends meanwhile).</li>" +
          "</ul>",
```

- [ ] **Step 2: Syntax check** (command above) → `SYNTAX_OK`.

---

## Task 4: Chinese strings

**Files:** Modify `app/index.html`, Chinese table (`I18N.zh`).

- [ ] **Step 1:** Replace everything from `        helpBodyHtml:` (line ~1914 before Task 3; shifts after it) through the line `          "</ol>",` just before `        reset: "Reset",` in the zh table with:

```js
        helpConnectHtml:
          "<h4>连接机器人</h4>" +
          "<p>请使用 Chrome，按以下顺序尝试：</p>" +
          "<ol>" +
          "<li><b>蓝牙（推荐）</b> — 点顶栏的 <b>蓝牙</b>。Chrome 会列出附近的 Petoi 机器人（名称以 Bittle、Nybble、Quaddle、Petoi 或 Mini 开头），不必先在系统蓝牙里配对。实时关节指令走蓝牙比 Wi-Fi 更快。再点一次 <b>蓝牙</b> 即断开。经典版 Nybble（NyBoard）：选择名称类似 <i>PetoiBLE-3671</i> 的蓝牙模块。</li>" +
          "<li><b>USB 数据线</b> — 插上 USB 后，在右侧诊断面板的 <b>串口监视器</b> 点 <b>🔌 连接</b>（Web Serial，115200）。串口还可用来配置 Wi-Fi（见下一步），并显示机器人的回传；也可以在其中手动输入指令。</li>" +
          "<li><b>Wi-Fi</b> — 在 <b>机器人 IP</b> 输入框填入 IP，点 <b>Quick Connect</b>。Quick Connect 也会尝试以前用过的 IP；若已连 USB，会向机器人查询 IP。都连不上时会打开 <b>WiFi 连接</b> 对话框：<b>Connect IP</b> 用已知地址连接；<b>Query IP</b>（需 USB）向机器人查询；<b>Connect WiFi</b>（需 USB）发送网络名称和密码，机器人报告 IP 后自动连接。请先断开蓝牙：蓝牙连接期间无法使用 Wi-Fi。</li>" +
          "</ol>" +
          "<ul>" +
          "<li>通过蓝牙或 USB 连接时会自动识别机器人型号；使用 Wi-Fi 时，请在 <b>机器人</b> 菜单中选择。</li>" +
          "<li>用过的 IP 会被保存，刷新页面后自动重连。IP 框下方的 <b>已连接</b> 列出在线的机器人；点其上的 × 可断开并忘记该 IP。</li>" +
          "</ul>",
        helpModesHtml:
          "<h4>模式</h4>" +
          "<p>左上角拨盘选择模式，本帮助只显示当前模式。<b>肘膝追踪</b>和<b>身体跟随</b>仅适用于 Quaddle；<b>手指追踪</b>和<b>手指抬腿</b>适用于所有机器人。当前机器人不支持的模式会变灰。</p>",
        helpModeElbowHtml:
          "<h4>肘膝追踪</h4>" +
          "<p>你的手肘和膝盖驱动机器人的腿。请全身入镜，并按屏幕提示操作：</p>" +
          "<table><thead><tr><th>看到</th><th>请做</th></tr></thead><tbody>" +
          "<tr><td><b>姿态无效！</b></td><td>站立或坐下，使双肘和双膝完整入镜</td></tr>" +
          "<tr><td><b>使双臂和双腿充分舒展，双肘抬过肩</b></td><td>充分舒展，双肘过肩</td></tr>" +
          "<tr><td><b>Keep your pose steady 3 → 2 → 1</b></td><td>保持舒展（双肘过肩）</td></tr>" +
          "<tr><td><b>Start moving your arms and legs!</b></td><td>开始控制，可放下手臂</td></tr>" +
          "</tbody></table>" +
          "<ul>" +
          "<li>倒计时中放下双臂，准备流程会重来。</li>" +
          "<li>姿态无效或离开画面约 <b>5 秒</b> 会重新准备；等待期间<b>不发送</b>关节指令。</li>" +
          "<li>倒计时结束时锁定舒展标定：双肘平均 pitch → 肩关节<b>最小角</b>；双膝平均 pitch → 髋关节<b>最大角</b>；另一端为<b>固定</b> pitch 跨度（之后不再动态扩大）。</li>" +
          "<li>肢体指令用 MediaPipe <b>三维世界坐标</b>在身体坐标系里解<b>矢状面 pitch</b>（上：髋→肩，前：胸向）。0°=下垂/伸直，180°=朝上。不再用关节到屏幕横线的垂距，因此透视和身体左右转对角度的影响小得多。</li>" +
          "<li>黄色轴为躯干朝下方向（pitch 0°），经过近似<b>肚脐</b>高度。</li>" +
          "<li>关节角经 1€ 滤波平滑，同时尽量保留快速转向拐点。</li>" +
          "<li><b>Reset</b> 清空舒展标定并重新准备。<b>🧍 站立</b> 让机器人回到站立姿势；重新完成准备即可恢复控制。</li>" +
          "</ul>",
        helpModeUpperHtml:
          "<h4>上半身追踪</h4>" +
          "<ul>" +
          "<li>头部、双肩和臀部入镜（无需膝盖）。出现<b>未识别头部！</b>时请面向摄像头。</li>" +
          "<li>双肘抬过肩即开始；无需标定。</li>" +
          "</ul>",
        helpModeFingerHtml:
          "<h4>手指追踪</h4>" +
          "<p>双手的食指和中指驱动腿，每条腿平滑地跟随对应手指。</p>" +
          "<ul>" +
          "<li><b>食指</b> → 前腿；<b>中指</b> → 后腿。左手/右手对应左/右腿。</li>" +
          "<li>开始时举起<b>双手</b>，手掌朝向镜头，食指和中指入镜且大方向朝上即可，不必伸直，并保持到倒计时结束。</li>" +
          "<li>指令用手指的<b>三维弯曲角</b>（MediaPipe 世界坐标：掌指关节 + PIP + DIP），不是画面上的投影角。食指 <b>15°–40°</b>、中指 <b>18°–50°</b> 各自铺满关节可动范围（b±range）。读数越小越靠近负角度极限，越大越靠近正角度极限。</li>" +
          "<li>倒计时中放下双手或手指不再朝上会重新准备。丢失双手识别约 <b>2 秒</b>后重新准备，等待期间<b>不发送</b>关节指令。</li>" +
          "<li><b>🧍 站立</b> 让机器人回到站立姿势；重新完成准备即可恢复控制。</li>" +
          "</ul>",
        helpModeFingerStepHtml:
          "<h4>手指抬腿</h4>" +
          "<p>和手指追踪用同样的双手，但每条腿只有抬起或落地两种状态。</p>" +
          "<ul>" +
          "<li><b>食指</b> → 前腿；<b>中指</b> → 后腿。左手/右手对应左/右腿。</li>" +
          "<li>手指向下弯（≥ 范围的 40%）并持续 3 帧 → 对应腿<b>向前抬到最高姿态</b>；伸直（≤ 范围的 35%）并持续 3 帧 → 该腿<b>落回地面</b>（neutral）。两个阈值之间保持当前状态。左前/右前/右后/左后区间：<b>15–63° / 6–73° / 14–75° / 22–72°</b>。</li>" +
          "<li>开始时举起双手，食指和中指朝上，并保持到倒计时结束。只需双手即可；有头部的机器人在识别到你的头部后头会跟随，平滑更稳。</li>" +
          "<li>丢失双手识别约 <b>2 秒</b>后重新准备，等待期间<b>不发送</b>关节指令。</li>" +
          "<li><b>🧍 站立</b> 让机器人回到站立姿势；重新完成准备即可恢复控制。</li>" +
          "</ul>",
        helpFingerHeadWaitHtml:
          "<p>这台机器人有头部，所以倒计时还要等识别到你的头部。出现<b>未识别头部！</b>时，请面向镜头，让头部和双手都在画面中。开始控制后只需双手；若丢失头部，机器人的头保持最后的角度。</p>",
        helpFingerHeadPanTiltHtml:
          "<p><b>头部跟随：</b>面向镜头，双耳可见。左右转头、上下点头，机器人的头都会跟随。</p>",
        helpFingerHeadPanHtml:
          "<p><b>头部跟随：</b>面向镜头，双耳可见。左右转头，机器人的头只会左右转（它没有上下转头的关节）。</p>",
        helpFingerTailHtml:
          "<p><b>尾巴：</b>你的<b>左手拇指</b>（屏幕上高亮并标有 <i>tail</i>）控制尾巴摆动。让拇指远离或靠近手掌即可；开始控制时拇指的位置为中位。拇指的小幅移动会被忽略，所以动其他手指不会让尾巴乱摆。</p>",
        helpMirrorHtml:
          "<p><b>🪞 镜像</b>（顶栏）：开 — 头和尾巴像镜子里的你一样动；关 — 和你同方向转。上下点头不做镜像。该设置会保存在本浏览器中。</p>",
        helpModeEyeHtml:
          "<h4>身体跟随</h4>" +
          "<p>机器人会根据你身体的位置做出反应：眼睛看向你、<b>朝你侧倾</b>，若开启走动则会<b>朝你走近或后退</b>。没有倒计时。</p>" +
          "<ul>" +
          "<li>由<b>躯干位置</b>决定眼球朝向，而不是头的转向。向左走，眼球跟着你。若肩部不可见，则退回使用头部位置。</li>" +
          "<li><b>走动</b>默认关闭，需按顶栏的 <b>🚶 走动</b> 开启，且每次刷新页面都会复位为关闭。你走近镜头，机器人向你迈几步；你后退，它也后退。<b>开启前请先在桌边放好挡块。</b><b>🧍 站立</b> 会关闭走动并让机器人站立。</li>" +
          "<li>侧倾与走动无法同时进行（固件只在站立静止时侧倾），因此两者交替：你静止时侧倾，你移动时迈步。</li>" +
          "<li>侧倾和视线是<b>同一个信号</b>：固件会把眼球朝向换算成腿部角度，两者无法分开。在浏览器控制台用 <code>EYE_TUNE.gain</code> 可同时缩放二者（数值越小，眼动越含蓄，侧倾也越小）。</li>" +
          "<li>两人同时入镜时看<b>更近</b>的那位（头部看起来更大）。除非另一人明显更近并保持半秒，否则不会来回切换。</li>" +
          "<li>走出画面约 <b>0.4 秒</b>后眼球回正，交还给机器人自己的待机行为。</li>" +
          "<li><b>请保持机器人水平。</b>视线是叠加在机器人倾角传感器之上的，机身倾斜会导致瞄偏。倾斜机器人时能看到眼睛自行移动。</li>" +
          "<li><b>需要较新固件。</b>演示前自检：在串口输入框发送 <code>ve</code>，再发送 <code>bytes:[74,114,40,0,126]</code>。若眼球不动，说明固件过旧，本模式无法工作。</li>" +
          "<li><b>隐私：</b>摄像头画面仅在本页面内处理，不存储、不记录、不上传任何图像或人脸数据。</li>" +
          "</ul>",
        helpMultiPlayerHtml:
          "<h4>多人 / 多机（最多 2 人）</h4>" +
          "<ul>" +
          "<li><b>1 人</b>准备好 → 同步控制所有已连接机器人。</li>" +
          "<li><b>2 人 1 机</b> → 先被识别的人控制。</li>" +
          "<li><b>2 人 2 机</b> → 屏幕左右分列，各自独立准备与控制（左→右 ↔ 连接顺序）；一人姿态无效不影响另一人。</li>" +
          "<li>姿态无效 / 离开画面约 <b>5 秒</b> 只重置该人的准备流程（其间暂停该人的指令发送）。</li>" +
          "</ul>",
```

Note: the zh elbow table quotes `Keep your pose steady` and `Start moving your arms and legs!` in English because that is what the zh UI shows today (`getReadyN` / `readyFlash-body` are untranslated in `I18N.zh`). Translating those prompts is out of scope; if Kai translates them later, update these two cells to match.

- [ ] **Step 2: Syntax check** → `SYNTAX_OK`.

---

## Task 5: Render the sections

**Files:** Modify `app/index.html`.

- [ ] **Step 1: Markup** (line ~1532). Replace

```html
    <div class="help-body dark-scrollbar" id="helpBody" data-i18n-html="helpBodyHtml"></div>
```

with

```html
    <div class="help-body dark-scrollbar" id="helpBody"></div>
```

- [ ] **Step 2: Import** (robot-profiles import list, line ~1626). Replace

```js
      isFingerMode,
      mirrorHeadTail,
```

with

```js
      isFingerMode,
      mirrorHeadTail,
      helpSectionKeys,
```

- [ ] **Step 3: Render function + open handler** (line ~8789). Replace

```js
    function showHelpDialog() {
      document.getElementById("helpOverlay").classList.add("visible");
```

with

```js
    /** Help = shared Connect + Modes sections, then the current mode's help for the current robot. */
    function renderHelpBody() {
      const body = document.getElementById("helpBody");
      if (!body) return;
      body.innerHTML = helpSectionKeys(trackMode, activeProfile()).map((k) => t(k)).join("");
      body.scrollTop = 0;
    }
    function showHelpDialog() {
      renderHelpBody();
      document.getElementById("helpOverlay").classList.add("visible");
```

- [ ] **Step 4: Language switch** — in `applyI18n()` (line ~2141), replace

```js
      const langSelect = document.getElementById("langSelect");
      if (langSelect) langSelect.value = currentLang;
```

with

```js
      const langSelect = document.getElementById("langSelect");
      if (langSelect) langSelect.value = currentLang;
      renderHelpBody();
```

(`renderHelpBody` is a top-level function declaration in the same module, so it is hoisted; `applyI18n` is first called at line ~8903, after `trackMode` (line ~2501) and `robotProfileId` are initialised.)

- [ ] **Step 5: Run everything**

Run: `node --test tests/` → expected **81 pass, 0 fail**.
Run the syntax check → `SYNTAX_OK`.
Run: `grep -n "helpBodyHtml" "/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head/app/index.html"` → no output.

- [ ] **Step 6: Commit** — `git add app/index.html && git commit -m "Help: shared Connect section (Bluetooth first) + help for the current mode and robot"`

---

## Task 6: Browser check (manual; needs Kai or a browser session)

Serve the app (e.g. `python3 -m http.server 8765` from `app/`), open in Chrome, then for each row open **❓ Help** and check the sections shown:

| Robot menu | Mode | Expect after Connect + Modes |
|---|---|---|
| Quaddle | Elbow & Knee | Elbow & Knee Tracking, Two players |
| Quaddle | Body Follow | Body Follow |
| Quaddle | Finger Tracking | Finger Tracking only (no head / tail / Mirror) |
| Nybble Q | Finger Tracking | Finger Tracking, head-wait, head up/down/left/right, Tail, Mirror |
| Nybble Q | Finger Step | Finger Step, head up/down/left/right, Tail, Mirror |
| Bittle X | Finger Step | Finger Step, head left/right only, Mirror |

- [ ] Switch language to 中文 with Help closed, reopen Help → Chinese, same sections.
- [ ] Long help scrolls; reopening starts at the top.

---

## Corrections vs. the old `helpBodyHtml` (why some text changed)

1. Old help: "Use **Quick Connect**, or open **WiFi Connect**" — there is no WiFi Connect button; the dialog opens only from `quickConnect()` when it finds no IP or every IP fails (`app/index.html` ~5689–5722). New text says so.
2. Old table rows **Extend…**, **Get Ready 3→2→1**, **READY!** — the screen shows `raiseArmsPrompt` ("Fully extend arms and legs, raise elbows above shoulders"), `getReadyN` ("Keep your pose steady {n}") and `readyFlash-body` ("Start moving your arms and legs!"); "READY!" is never shown. New table quotes the real prompts. Same fix for "At READY!" → "When the countdown ends".
3. Old zh table row **Invalid pose!** — the zh UI shows `poseIllegal` = "姿态无效！". Fixed.
4. Old help recommended serial / Wi-Fi first ("Suggested first run": serial → Query IP → Connect IP); owner wants Bluetooth first. Section dropped; Connect section ordered Bluetooth → USB → Wi-Fi.
5. Old help never mentioned the **left thumb → tail** (Nybble Q only, `fingerTail`); it only said Mirror affects "head and tail". Added as `helpFingerTailHtml`, shown only on Nybble Q.
6. Old help never said Elbow & Knee and Body Follow are **Quaddle only** (`modes` in `ROBOT_PROFILES`). Added in `helpModesHtml`.
7. Old "Upper Body (Nybble)" row describes a mode that is hidden on every robot (no profile lists `"upper"`). Kept only in `helpModeUpperHtml`, which is unreachable today.
8. Old "Online IPs are shown fixed under the ready prompt" — dropped (UI-layout detail; not verified in this pass).
