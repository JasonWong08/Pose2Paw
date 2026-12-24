# Bluetooth command delivery and connect-time detection — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Over Bluetooth, every command reaches the OpenCatEsp32 firmware (no "Undefined token!", no lost knees or tail, Stand always works), and connecting identifies the robot without making it rest.

**Source:** Antigravity review of `feature/finger-head`, findings 1–4, each checked against `OpenCatEsp32-Quadruped-Robot/src` (bleUart.h, reaction.h, tools.h, motion.h, moduleManager.h).

**Branch / worktree:** `feature/finger-head`, `/Users/kaikai/projects/petoi codes/CamWalkingGame-finger-head`. Wi-Fi and USB serial paths are not changed.

---

## What the firmware does (verified)

1. **One shared command buffer.** `onWrite` (bleUart.h:48) copies each BLE write into the global `token`/`newCmd`. When `reaction()` finishes a command it echoes the token and calls `resetCmd()` (tools.h:197), which clears `newCmd` and `cmdLen`. A write that arrives **while the robot is still executing the previous command** is wiped, and the next loop reads the empty buffer as "Undefined token!" (reaction.h:1562).
2. **Moves take time.** `transform()` (motion.h:183) runs about `maxDiff / speed` steps of ~8 ms, so with our speed 2 a 120° head turn takes ~500 ms, and a 180° move ~720 ms, before the echo.
3. **Connect hold.** On connect, `detectBle()` (bleUart.h:161) blocks for `HOLD_TIME` = 1500 ms. Then it notifies `"Petoi " + MODEL` (no newline) and `"p"`, and sets `token = 'd'`. `reaction()` only runs when a write arrived (`newCmdIdx`, set by `readBle`). So:
   - With no write during the hold, nothing happens.
   - With a write during the hold (our `?`), it runs as `d` (rest) with an empty argument → `loadBySkillName("rest"); shutServos();` (reaction.h:660) and prints `g`.
   - That explains the earlier failed detection string **"Petoi Nybble Qpg"**: banner + `p` + `g`, i.e. our `?` turned into rest.

## What our code does wrong

| # | Where (index.html) | Problem |
|---|---|---|
| 1 | `_createBleWriter` | Waits for the echo only **between** the halves of a split `I`. After the last half the queue is released at once, so the next command can land mid-move and be wiped. |
| 1b | `sendRobotCommand` | For BLE it waits for an `I` from a position taken before sending, so the **first half's** echo counts as done. |
| 1c | `flushCommandQueue` | Paces by an estimated move time (`estimateJointMoveMs`), not by the echo, so commands pile into the writer while the robot still moves. |
| 2 | `attachBle` → `sendConnectInitCmds` → `detectRobotProfile` | Sends `?` immediately, inside the 1.5 s hold. |
| 3 | `BLE_SPLIT_ECHO_MS = 300` | Shorter than a big move (~500–720 ms); on timeout the next half is sent anyway and wiped. |
| 4 | `ingestSerialText` | Trims `serialBuffer` from 16 000 to 8 000 chars, but callers hold indexes into it (`waitForToken`, `detectRobotProfile`, `turnGyroOffByToggle`, …). After a trim those indexes point past the end, so a wait times out falsely, e.g. "kup failed: Token timeout: k". |

## Design

- **A. Positions that survive trimming (fix 4).** `SerialLog` keeps the text and a count of dropped characters. `pos()` is an absolute position (dropped + length) and `since(pos)` returns the text after it. Trimming changes neither. `transport.serialBuffer` stays (read-only, for display); every caller that saved an index switches to `serialPos()` / `serialSince(pos)`.
- **B. Echo-paced BLE writer (fixes 1, 3).** The writer sends one frame, then waits for that frame's echo line before the next write, **including after the last frame**. The echo is the frame's token, its first byte (`I` for joint frames, `k` for `kup`, …). Timeouts: 1000 ms for `I` (worst-case move plus BLE latency), 3000 ms for other tokens (skills such as `kup`). A timeout on a middle frame logs a warning and goes on; a timeout on the last frame rejects the write with `Token timeout: <t>`. The queue is released either way, so one lost echo never blocks the robot.
- **C. `sendRobotCommand` over BLE (fix 1b).** It awaits `transport.send()`, which now resolves only after the last frame's echo, and drops its own `waitForToken`. Wi-Fi and USB are unchanged.
- **D. One command in flight per queue (fix 1c).** `flushCommandQueue` releases `q.busy` only when **both** the estimated move time has passed **and** the send has settled, so the newest angles are sent next instead of a backlog. Clearing the queue (`clearAllCmdQueues`) bumps a generation number, so a late settle cannot restart a cleared queue.
- **E. Connect after the banner (fix 2).** `attachBle` waits up to 2500 ms for text starting `Petoi ` (the firmware's banner), then 100 ms more, and only then runs `sendConnectInitCmds`. The banner names the model, so `profileFromBanner()` picks the profile without sending `?`. If no banner comes (classic Nybble's JDY-23 module or older firmware), it falls back to today's `?` query, sent after the hold.

The pure parts live in modules so the real code is tested in Node:
- `app/ble-uart.js`:
  - `SerialLog`;
  - `createEchoPacedWriter(rx, log, opts)`, the writer itself, taking `splitIFrame` and the timeouts as options;
  - `frameToken(frame)`.
- `app/robot-profiles.js`: `profileFromBanner(text)`.

## Tests first (round trip through the real code)

`tests/ble-uart.test.mjs` gets a **fake firmware** that behaves like bleUart.h + reaction.h:
- It takes writes via a fake `rx.writeValueWithoutResponse`.
- If a write arrives while it is "moving", that write is **wiped** and the fake records "Undefined token!".
- Otherwise it "moves" for `ms(frame)` and then appends the token line to the `SerialLog`.

The tests:

- [ ] Two split `I` commands back to back, where the first half needs 500 ms: every frame executes; 0 wiped. (Fails with today's writer: half 2 is wiped at 300 ms, and command 2 lands mid-move.)
- [ ] `kup` right after a split `I`: `kup` executes. (Today it's wiped.)
- [ ] The write promise resolves only after the **last** frame's echo; the first half's echo does not resolve it.
- [ ] Fake firmware that never echoes: the write rejects with `Token timeout: I` after ~1000 ms, and the next write still goes out.
- [ ] `SerialLog`: append 20 000 chars, then a position from before the trim plus a later `I` line → `since(pos)` contains `I`, and `waitForToken` resolves.
- [ ] `profileFromBanner("Petoi Nybble Qpg")` → `nybbleQ`; `"Petoi Quaddle"` → `quaddle`; `"Petoi Nybble"` → the classic `nybble` profile, not `nybbleQ` (longest model match); `"hello"` → null.

## Tasks

### Task 1: SerialLog (fix 4)
- [ ] Tests above for `SerialLog` (fail: no module export).
- [ ] `SerialLog` in `app/ble-uart.js`. In index.html: `ingestSerialText` appends to it; add `transport.serialPos()` and `transport.serialSince(pos)`; `waitForToken`, `waitForWifiIp` and every `serialBuffer.length` / `serialBuffer.slice(from)` caller (index.html lines ~4481, 4541, 4548, 4951, 4954, 5352, 5664) use them. Resets (`serialBuffer = ""` on connect) become `log.clear()`, which keeps positions increasing.
- [ ] `node --test tests/` passes; page has no console errors. Commit.

### Task 2: Echo-paced writer (fixes 1, 3)
- [ ] Fake-firmware tests above (fail against a copy of today's writer logic).
- [ ] `createEchoPacedWriter` in `app/ble-uart.js`; `_createBleWriter` becomes a one-line call to it. Remove `BLE_SPLIT_ECHO_MS`; add `BLE_ECHO_MS_I = 1000`, `BLE_ECHO_MS_OTHER = 3000`.
- [ ] Tests pass. Commit.

### Task 3: sendRobotCommand and the joint queue (fixes 1b, 1c)
- [ ] BLE branch of `sendRobotCommand` awaits `transport.send()` only.
- [ ] `flushCommandQueue`: `q.gen`; busy until `Promise.all([sendSettled, delay(waitMs)])`; `clearAllCmdQueues` bumps `q.gen` and clears as today.
- [ ] Syntax check, tests, page loads. Commit.

### Task 4: Connect after the banner (fix 2)
- [ ] `profileFromBanner` tests, then the function.
- [ ] `attachBle`: wait for the banner (2500 ms max) + 100 ms, then `sendConnectInitCmds`. If the banner named a model, use it and skip `?`; console line "Bluetooth: robot says Petoi Nybble Q".
- [ ] Commit.

### Task 5: Hardware check with Kai (Nybble Q over Bluetooth)
- [ ] Connect: the console names the robot, the Robot menu switches by itself, the robot does **not** go limp.
- [ ] Finger mode for 5+ minutes with fast head turns and tail moves: the serial log shows no "Undefined token!", and the knees and tail keep following.
- [ ] Press Stand while moving: the robot stands every time, with no "kup failed".
- [ ] Quaddle over Wi-Fi: unchanged.

## Not in this plan

Review findings 5–12: the rotated camera breaking head follow, the "hands lost" vs "head not found" status text, Stand in Body Follow, the Robot menu skipping Wi-Fi robots, and the four hidden Upper Body issues. These are left for later.
- **Porting to `feature/nybble-q` (PR #5):** still waits on your decision about that PR.
