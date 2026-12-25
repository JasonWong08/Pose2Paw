# Robot State Guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep gyro reactions and random mode off for the whole session on the OpenCatEsp32 robots (Quaddle, Nybble Q, Bittle X, Bittle X+Arm), not only at connect.

**Evidence (Nybble Q, Bluetooth, 2026-12-24 17:22–17:31, serial log):**
- Random mode was already on at connect (`k i scrh`, `k i snf`, `k i bx` every 5 s) with no `Z` printed: something sent `z` since the robot's last boot. Kai's `z` at 17:24:33 got the reply `z` (off).
- `G` at 17:24:33, then `MCU: … knock` → `C`, `up`, `k` at 17:24:42–17:25:20: gyro balance was back on. OpenCatEsp32 `reaction.h:370-375` sets `gyroBalanceQ = true` and prints `G` on the first command after rest (`d`), calibration or servo follow. The app sends `gb` only at connect.

**Firmware facts used (OpenCatEsp32-Quadruped-Robot 6f7c226, `reaction.h:494-507`):** `z` toggles random mode and replies `Z` (now on) or `z` (now off); a bare `g` toggles gyro balance; `gb` turns balance off and replies `g`. Random mode is not saved (boot: `autoSwitch = RANDOM_MIND`, false).

**Architecture:** One pure function in `app/robot-profiles.js`, `robotLineAction(profile, line)`, maps one received serial line to `"gyroOff"` (line is `G`, profile has `gyroOffCmd`) or `"randomOff"` (line is `Z`, profile has `randomOffCmd`), else null. `app/index.html` sets the transport's existing, unused `onLine` hook (called per received line in `ingestSerialText`) to send the matching command. Random mode at connect: the OpenCatEsp32 profiles send one `z` as their last init command; if the reply is `Z` (it was off, now on), the line rule sends `z` again, so it ends off either way.

**Scope:** USB and Bluetooth only (Wi-Fi replies don't come through `ingestSerialText`). Classic Nybble and Bittle (NyBoard firmware) unchanged: their `g`/`z` replies are not checked. Quaddle's existing `z1` is left as is (separate question: it may turn random mode on; see Kai).

**Side effect to accept:** while the app is connected, typing `z` in the Serial Monitor to turn random mode on is undone at once, and a manual bare `g` that turns gyro on is undone too.

---

### Task 1: `robotLineAction` and profile fields

**Files:** `app/robot-profiles.js`, `tests/robot-profiles.test.mjs`

- [ ] **Step 1: Failing tests** (import `robotLineAction`):

```js
test("robotLineAction: G (gyro back on after a rest) asks for gb again", () => {
  for (const id of ["quaddle", "nybbleQ", "bittleX", "bittleXArm"]) {
    assert.equal(robotLineAction(ROBOT_PROFILES[id], "G"), "gyroOff", id);
    assert.equal(robotLineAction(ROBOT_PROFILES[id], " G\r"), "gyroOff", id);
  }
});

test("robotLineAction: Z (random mode now on) asks for z on the OpenCatEsp32 robots", () => {
  for (const id of ["nybbleQ", "bittleX", "bittleXArm"]) assert.equal(robotLineAction(ROBOT_PROFILES[id], "Z"), "randomOff", id);
  assert.equal(robotLineAction(ROBOT_PROFILES.quaddle, "Z"), null); // Quaddle's z1 is a separate question
});

test("robotLineAction: other lines and NyBoard robots do nothing", () => {
  for (const line of ["g", "z", "Petoi Nybble QpG", "MCU: 7.03 -9.07 30.00 -59.2 0.9 1.6knock", "kup", ""]) {
    assert.equal(robotLineAction(NQ, line), null, line);
  }
  assert.equal(robotLineAction(ROBOT_PROFILES.nybble, "G"), null);
  assert.equal(robotLineAction(ROBOT_PROFILES.bittle, "Z"), null);
});

test("OpenCatEsp32 robots end setup with one z (random mode probe), sent as ASCII", () => {
  for (const id of ["nybbleQ", "bittleX", "bittleXArm"]) {
    const last = ROBOT_PROFILES[id].initCmds.at(-1);
    assert.equal(last.label, "z", id);
    assert.equal(encodeCommand(last.token, last.params), "z", id);
  }
});
```

- [ ] **Step 2:** `node --test tests/` → FAIL (no export).
- [ ] **Step 3: Implement.** In `app/robot-profiles.js`:

```js
/**
 * One received serial line → what the app should send back, for the OpenCatEsp32 robots.
 * "G": gyro balance came back on (firmware does this after rest/calibration) → "gyroOff" (profile.gyroOffCmd).
 * "Z": random mode is now on → "randomOff" (profile.randomOffCmd, a z toggles it off). Else null.
 */
export function robotLineAction(profile, line) {
  const s = String(line).trim();
  if (s === "G" && profile.gyroOffCmd) return "gyroOff";
  if (s === "Z" && profile.randomOffCmd) return "randomOff";
  return null;
}
```

  Profiles:
  - `quaddle`: add `gyroOffCmd: { token: "g", params: ["b"], label: "gb" },`
  - `nybbleQ`: keep `gyroOffCmd`; add `randomOffCmd: { token: "z", params: [], label: "z" },`; append `{ token: "z", params: [], label: "z" }` to `initCmds` (comment: "random mode probe: replies z (now off) or Z (now on → the app sends z again)").
  - `bittleX`: add the same `gyroOffCmd`, `randomOffCmd` and the `z` init command (`bittleXArm` inherits).
  - Update the nybbleQ comment "No z: it toggles random mind, which is off by default." to the probe explanation.
- [ ] **Step 4:** `node --test tests/` → PASS. Check the existing init-command tests still pass; update any that list nybbleQ's/bittleX's `initCmds` exactly.
- [ ] **Step 5: Commit** `robotLineAction: G and Z replies → gb and z`.

### Task 2: Wire it to received lines

**Files:** `app/index.html`

- [ ] **Step 1:** Import `robotLineAction`. After `const transport = new RobotTransport();` (~line 5157):

```js
    /** Keep gyro reactions and random mode off all session: answer the robot's G and Z (robotLineAction). */
    let lastLineActionAt = 0;
    transport.onLine = (line) => {
      const action = robotProfileKnown ? robotLineAction(activeProfile(), line) : null;
      if (!action || !transport.isConnected()) return;
      const now = performance.now();
      if (now - lastLineActionAt < 500) return; // one answer per burst
      lastLineActionAt = now;
      const c = action === "gyroOff" ? activeProfile().gyroOffCmd : activeProfile().randomOffCmd;
      transport
        .send(c.text || encodeCommand(c.token, c.params), { addNewline: true, logConsole: false, logSerial: false })
        .then(() => addConsoleMessage((action === "gyroOff" ? "Gyro came back on; sent " : "Random mode came on; sent ") + c.label, "warn"))
        .catch(() => {});
    };
```

- [ ] **Step 2:** Syntax check (largest module script → scratchpad → `node --check`); `node --test tests/` green.
- [ ] **Step 3:** Browser (own tab, port 8086): page loads, no console errors.
- [ ] **Step 4: Commit** `Answer the robot's G and Z: gyro and random mode stay off`.

### Task 3: Help and README

- [ ] **Step 1:** README Connect section, after the setup-commands sentence: "Nybble Q, Bittle X and Bittle X+Arm also get one `z` to make sure random mode is off. If the robot turns gyro balance back on during a session (it does after resting), the app sends `gb` again; if random mode comes on, it sends `z`."
- [ ] **Step 2:** Help: extend the existing gyro/balance help line (the key that mentions `gb` and a restart) in all 7 languages with: "The app also sends gb again if the robot turns balancing back on after a rest, and keeps random mode off." Find the key with `grep -l "gb" app/i18n/en.json`.
- [ ] **Step 3: Commit** `Help and README: gyro and random mode stay off`.

## Verify on a robot (Kai)

1. Nybble Q by Bluetooth: console shows `Sent gb`, `Sent Xu`, `Sent z`; the serial log shows the replies `g`, `X`, then `z` (or `Z` followed by a second `z`). No random tricks afterwards.
2. Let it rest (`d`, e.g. send `d` in the Serial Monitor), then press 🧍 Stand: the log shows `G`, the console "Gyro came back on; sent gb", the reply `g`; no `knock` reactions while playing.
