# Wrong-Robot Warning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the firmware has told the app which robot it is (USB `?` reply or Bluetooth "Petoi <MODEL>" banner) and the user then picks a different robot in the Robot menu, show a visible warning next to the menu, with a one-click button to switch to the detected robot.

**Today (main, 635fe22):** on a USB or Bluetooth connect the app already switches the menu to the detected robot (`setRobotProfile(id, { source: "detected" })`, `app/index.html` ~4332 and ~4265). Nothing remembers that answer: a later menu pick of the wrong robot is accepted silently (only "Robot: X" in the console, which sits in the side pane).

**Design (defaults, Kai to confirm):**
- **Warn, don't block.** The user's pick still applies (the firmware's MODEL string could be wrong or customised); the warning stays until the menu matches the robot or the link closes.
- **Where:** a small amber chip right after the Robot menu in the top bar: "⚠ The robot says it is a Bittle X" + button "Use Bittle X". The select gets an amber border. Also one console line (warn).
- **When it clears:** the menu matches the detected robot (by the button or by hand), or USB/Bluetooth disconnects (the answer belongs to that link).
- **Out of scope:** Wi-Fi (the app asks no model over Wi-Fi today); a reply naming a model no profile knows (still "Robot not detected").

**Architecture:** A pure `robotMismatch(selectedId, detectedId)` in `app/robot-profiles.js` returns the detected profile id when both are known and differ, else null. `app/index.html` keeps `detectedProfileId` (set in `setRobotProfile` when `source === "detected"`, cleared in `setSerialConnectedUI(false)`, which both the USB close and the Bluetooth-lost paths call: lines 4924 and 5152) and calls `updateRobotMismatch()` from both places.

**Tech Stack:** Vanilla ES modules, `node --test`, i18n JSON (7 languages).

---

## Files

- Modify: `app/robot-profiles.js`: export `robotMismatch`.
- Modify: `tests/robot-profiles.test.mjs`: tests.
- Modify: `app/index.html`: markup after `#robotProfileSelect` (line 1377), CSS after `.robot-profile select` (line 92), state + `updateRobotMismatch()` near `setRobotProfile` (line 1819), hook in `setSerialConnectedUI` (line 3210).
- Modify: `app/i18n/{en,zh,zh-Hant,fr,es,ja,ko}.json`: keys `robotMismatch`, `robotMismatchUse`.
- Modify: `README.md`: one line in the Connect section.

### Task 1: `robotMismatch`

- [ ] **Step 1: Failing test** (add `robotMismatch,` to the import list, append):

```js
test("robotMismatch: warns only when the robot's answer and the menu differ", () => {
  assert.equal(robotMismatch("bittle", "bittleX"), "bittleX");
  assert.equal(robotMismatch("bittleX", "bittleXArm"), "bittleXArm");
  assert.equal(robotMismatch("bittleX", "bittleX"), null);
  assert.equal(robotMismatch("bittle", null), null); // not asked, or no answer
  assert.equal(robotMismatch("bittle", "nope"), null); // unknown id
});

test("robotMismatch: a real ? reply round-trips to the warning", () => {
  const detected = profileIdFromReply("Bittle X\r\n");
  assert.equal(robotMismatch("quaddle", detected), "bittleX");
});
```

- [ ] **Step 2:** `node --test tests/`: FAIL (no export).
- [ ] **Step 3: Implement** after `profileFromBanner` in `app/robot-profiles.js`:

```js
/** The robot's own answer (detectedId) vs the Robot menu (selectedId): the detected id when they differ, else null. */
export function robotMismatch(selectedId, detectedId) {
  if (!detectedId || !ROBOT_PROFILES[detectedId] || detectedId === selectedId) return null;
  return detectedId;
}
```

- [ ] **Step 4:** `node --test tests/`: PASS (98 + 2 = 100).
- [ ] **Step 5: Commit** `robotMismatch: the robot's answer vs the Robot menu`.

### Task 2: The warning in the page

- [ ] **Step 1: Markup**, right after `<select id="robotProfileSelect"></select>` and its closing `</label>`:

```html
        <span id="robotMismatch" class="robot-mismatch" role="alert" hidden>
          <span id="robotMismatchText"></span>
          <button type="button" id="robotMismatchUse"></button>
        </span>
```

- [ ] **Step 2: CSS** after `.robot-profile select { … }`:

```css
    .robot-profile select.mismatch { border-color: #d29922; }
    .robot-mismatch {
      display: inline-flex; align-items: center; gap: 0.35rem;
      font-size: 0.8rem; color: #e3b341; background: #2d2209;
      border: 1px solid #d29922; border-radius: 6px; padding: 0.2rem 0.45rem;
    }
    .robot-mismatch[hidden] { display: none; }
    .robot-mismatch button { font: inherit; padding: 0.1rem 0.45rem; }
```

- [ ] **Step 3: State and update**, after `function activeProfile()`; import `robotMismatch` from `./robot-profiles.js`:

```js
    /** The robot's own answer on this USB/Bluetooth link (? reply or banner); null until it answers, cleared on disconnect. */
    let detectedProfileId = null;
    let lastMismatchWarned = null;
    function updateRobotMismatch() {
      const id = robotMismatch(robotProfileId, detectedProfileId);
      const box = document.getElementById("robotMismatch");
      const sel = document.getElementById("robotProfileSelect");
      if (!box || !sel) return;
      box.hidden = !id;
      sel.classList.toggle("mismatch", !!id);
      if (!id) { lastMismatchWarned = null; return; }
      const d = ROBOT_PROFILES[id];
      document.getElementById("robotMismatchText").textContent = t("robotMismatch", { model: d.label });
      document.getElementById("robotMismatchUse").textContent = t("robotMismatchUse", { model: d.label });
      if (lastMismatchWarned !== robotProfileId + ">" + id) {
        lastMismatchWarned = robotProfileId + ">" + id;
        addConsoleMessage("Robot menu says " + activeProfile().label + ", but the robot says " + d.label, "warn");
      }
    }
```

- [ ] **Step 4: Hooks.**
  - In `setRobotProfile`, after `robotProfileId = id;`: `if (source === "detected") detectedProfileId = id;` and at the end of the function: `updateRobotMismatch();`
  - In `setSerialConnectedUI`, in the `else` (disconnected) branch: `detectedProfileId = null; updateRobotMismatch();`
  - Button, next to the Robot menu's `change` listener (~line 8320): `document.getElementById("robotMismatchUse").addEventListener("click", () => { if (detectedProfileId) setRobotProfile(detectedProfileId); });`
  - Language change: in the i18n refresh function that calls `refreshConnectedUi()` (~line 1736), add `if (typeof updateRobotMismatch === "function") updateRobotMismatch();` so the chip re-translates.
- [ ] **Step 5: Checks.** Syntax: extract the largest `<script type="module">` to the scratchpad, `node --check`. Browser (port 8085, own tab): set `detectedProfileId` cannot be reached from outside the module, so check by markup only: chip hidden at load, no console errors. The real flow is Kai's hardware check below.
- [ ] **Step 6: Commit** `Warn when the Robot menu disagrees with the robot's answer`.

### Task 3: Text

- [ ] **Step 1: i18n** (all 7 files, `{model}` placeholder):

| key | en |
|---|---|
| `robotMismatch` | `⚠ The robot says it is a {model}` |
| `robotMismatchUse` | `Use {model}` |

  zh `⚠ 机器人报告自己是 {model}` / `改用 {model}`; zh-Hant `⚠ 機器人回報自己是 {model}` / `改用 {model}`; fr `⚠ Le robot indique être un {model}` / `Utiliser {model}`; es `⚠ El robot dice que es un {model}` / `Usar {model}`; ja `⚠ ロボットは {model} だと応答しています` / `{model} を使う`; ko `⚠ 로봇이 {model}(이)라고 응답했어요` / `{model} 사용`.
  `node --test tests/` (i18n key parity) stays green.
- [ ] **Step 2: README**, Connect section, after the line about setup commands: "Over USB or Bluetooth the app asks the robot which model it is and picks it in the Robot menu; if you then pick a different robot, a ⚠ warning appears next to the menu with a button to switch back."
- [ ] **Step 3: Commit** `Help text and README: wrong-robot warning`.

## Verify on a robot (Kai)

1. Connect Bittle X by USB or Bluetooth: the menu switches to Bittle X, no warning.
2. Pick Bittle in the menu: amber warning "⚠ The robot says it is a Bittle X" + "Use Bittle X"; console line.
3. Press "Use Bittle X": warning goes, menu shows Bittle X.
4. Pick Bittle again, then disconnect: warning goes.
