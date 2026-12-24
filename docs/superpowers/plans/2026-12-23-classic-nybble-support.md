# Classic Nybble (NyBoard) Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let classic Nybble on the NyBoard follow a person in the camera, with the same modes as Nybble Q: Elbow & Knee mode (OpenCat-Imitation) and Finger mode (front legs).

**Architecture:** One more entry in `ROBOT_PROFILES` (`app/robot-profiles.js`). It reuses the `"imitation"` pose mapping and the Nybble constants from PR #5. Only the joint limits differ from Nybble Q. The Robot menu lists every profile, and `?` detection matches the `MODEL` line. The one app change is Bluetooth LE: the NyBoard's JDY-23 dongle uses service `0xFFE0`, so the BLE link tries Nordic UART first and then JDY-23, as PetoiWebCoding does (new `app/ble-uart.js`).

**Tech Stack:** Plain ES module, `node --test`.

**Branch:** `feature/nybble-classic`, stacked on `feature/nybble-q` (PR #5), which is stacked on `feature/robot-profiles` (PR #4). Worktree: `/Users/kaikai/projects/petoi codes/CamWalkingGame-nybble-classic`.

---

## Facts from the firmware

Source: `PetoiCamp/OpenCat-Quadruped-Robot`, `origin/main` at `314a011`. The local clone's checked-out branch is a README branch, so read `origin/main` with `git show origin/main:<path>`.

| Fact | Where |
|---|---|
| `MODEL "Nybble"`, `HEAD`, `TAIL`, `X_LEG`, `WALKING_DOF 8` | `src/OpenCat.h:154-162` |
| `?` replies `MODEL`, then `SOFTWARE_VERSION` (e.g. `N_260806`), one per line | `src/reaction.h:91-96`, `src/OpenCat.h:1` |
| The boot banner also prints `MODEL` on its own line | `src/OpenCat.h:459` |
| Binary `I` on by default (`BINARY_COMMAND`); it is turned off only when `RANDOM_MIND` is on | `src/OpenCat.h:254`, `:384` |
| `I` reads int8 pairs until `~`; angle 126 can't be sent | `src/io.h:21-22`, `src/reaction.h:353-375` |
| Serial read gap timeout is 5 ms (`SERIAL_TIMEOUT 5`) | `src/OpenCat.h:9`, `src/io.h:28-47` |
| NyBoard V1_x serial: 115200 baud (the app's `BAUD`) | `src/OpenCat.h:125-148`, `app/index.html:2100` |
| NyBoard Bluetooth: JDY-23 dongle. BLE name like `PetoiBLE-3671`, service `0xFFE0`, one characteristic `0xFFE1` for both write and notify. Bluetooth serial name like `Petoi-3671`, PIN `0000` or `1234` | PetoiWebCoding `main.html:6061-6125` (`connectBleSerial`), `lang/translations.js:725-728` (`origin/main` `958ff27`) |
| `g` toggles gyro fineness, `G` toggles gyro balance (on by default), `z` toggles random mind; none takes a value | `src/OpenCat.h:222-223, 241, 340-343`, `src/reaction.h:98-155` |
| Joint limits (Nybble branch): j0 ±120, j1 −80..45, j8/9 −100..80, j10/11 −80..100, j12/13 −60..120, j14/15 −120..60 | `src/OpenCat.h:15-37` |
| `balance` posture: j8-15 = 30, 30, −30, −30, 30, 30, −30, −30 (same as Nybble Q) | `src/InstinctNybble.h:433-435` |

So the classic Nybble profile is Nybble Q's with other limits. OpenCat-Imitation's constants were written for this robot.

## Decisions

- **Profile id `nybble`, label `Nybble`, models `["Nybble"]`.** Detection matches whole lines, so a `Nybble Q` reply never selects it.
- **`initCmds: []`.** On this firmware `g`, `G` and `z` are toggles with no value. Sending Quaddle's `z1`/`gb` would flip them blindly. Gyro balance stays on, as on Nybble Q (hardware check).
- **Connections: USB, Bluetooth serial and Bluetooth LE.**
  - USB: the port chooser already lists CH340 (`0x1a86`).
  - Bluetooth serial (paired `Petoi-xxxx`): the port chooser already offers Bluetooth serial ports (`bluetoothServiceClassId: 0x1101`). No change.
  - Bluetooth LE (`PetoiBLE-xxxx`): new. `requestDevice` also asks for service `0xFFE0` (and lists devices advertising it), and `attachBle` falls back to it when Nordic UART is missing. Quaddle, Nybble Q and Bittle X keep Nordic UART, tried first.
  - Wi-Fi: the NyBoard has none; out of scope.
- **Risk on Bluetooth LE, hardware check:** the NyBoard ends a binary command after a 5 ms gap with no new byte (`SERIAL_TIMEOUT 5`). Nybble's `I` frame is 22 bytes and goes out as two BLE writes (20 + 2, same as PetoiWebCoding). If the dongle passes them more than 5 ms apart, the firmware would read a cut frame. If that happens, splitting `I` frames to 20 bytes on JDY-23 links gets its own plan.
- **Same left/right rule and head tilt formula as Nybble Q.** Whatever Kai decides for Nybble Q applies here too. Classic Nybble's head tilt limit (−80..45) gives the same problem: the formula reaches −80..−30, never level.

## File Structure

- Modify: `app/robot-profiles.js`: add the `nybble` profile.
- Modify: `tests/robot-profiles.test.mjs`: Nybble round-trip, clamp, finger and detection tests.
- Create: `app/ble-uart.js`: BLE UART service ids and `openBleUart(server)` (Nordic first, then JDY-23). Pure: takes a GATT server, no DOM.
- Create: `tests/ble-uart.test.mjs`: `openBleUart` against fake GATT servers.
- Modify: `app/index.html`: import `ble-uart.js`, use it in `requestDevice` and `attachBle`; en/zh help line.
- Modify: `README.md`: FAQ line.

---

### Task 1: Classic Nybble profile

**Files:**
- Modify: `app/robot-profiles.js` (after the `nybbleQ` entry)
- Test: `tests/robot-profiles.test.mjs` (append)

- [ ] **Step 1: Write the failing tests** (append to `tests/robot-profiles.test.mjs`)

```js
const NC = ROBOT_PROFILES.nybble;

test("Nybble pose A round-trips through encodeCommand as the firmware reads it", () => {
  const n = neckAngles(A.ls, A.rs, A.nose);
  const ang = {
    neckH: n.neckH,
    neckV: n.neckV,
    shoulderL: shoulderAngle(A.ls, A.lh, A.le),
    shoulderR: shoulderAngle(A.rs, A.rh, A.re),
    elbowL: elbowAngle(A.ls, A.le, A.lw),
    elbowR: elbowAngle(A.rs, A.re, A.rw),
    spine: spineAngle(A.ls, A.rs, A.lh, A.rh),
  };
  const values = clampToProfile(NC, imitationValues(NC, ang));
  // Knees 105 fit classic Nybble's -60..120 (Nybble Q clamps them to 80).
  assert.deepEqual(decodeI(encodeCommand("I", jointPairs(NC, values))),
    [0, 0, 1, -75, 8, 60, 9, 60, 10, -45, 11, -45, 12, 105, 13, 105, 14, -30, 15, -30]);
});

test("Nybble clamps to its own firmware limits", () => {
  assert.deepEqual(clampToProfile(NC, [0, 90, -200, -200, 200, 200, 200, 200, -200, -200]),
    [0, 45, -100, -100, 100, 100, 120, 120, -120, -120]);
});

test("Nybble finger deltas move the front legs from balance; the rest hold", () => {
  assert.deepEqual(gaitValues(NC, [10, -10, 5, -5]), [0, 0, 40, 20, -30, -30, 25, 35, -30, -30]);
});

test("profileIdFromReply tells Nybble from Nybble Q", () => {
  assert.equal(profileIdFromReply("noise\r\nNybble\r\nN_260806\r\n"), "nybble");
  assert.equal(profileIdFromReply("Nybble Q\r\n"), "nybbleQ");
});
```

- [ ] **Step 2: Run, expect FAIL**

Run: `cd "/Users/kaikai/projects/petoi codes/CamWalkingGame-nybble-classic" && node --test tests/`
Expected: the 4 new tests fail (`NC` is undefined); the other 20 pass.

- [ ] **Step 3: Add the profile** (in `ROBOT_PROFILES`, after `nybbleQ`)

```js
  nybble: {
    id: "nybble",
    label: "Nybble",
    models: ["Nybble"],
    // OpenCat-Quadruped-Robot (NyBoard), NYBBLE build. Same joints and balance as Nybble Q.
    jointIds: [0, 1, 8, 9, 10, 11, 12, 13, 14, 15],
    neutral: [0, 0, 30, 30, -30, -30, 30, 30, -30, -30], // balance, InstinctNybble.h
    limits: [ // angleLimit[], src/OpenCat.h Nybble branch
      [-120, 120], [-80, 45], [-100, 80], [-100, 80], [-80, 100],
      [-80, 100], [-60, 120], [-60, 120], [-120, 60], [-120, 60],
    ],
    gaitJoints: [8, 9, 13, 12], // finger: index → shoulders, middle → front knees (signs unverified)
    poseMapping: "imitation",
    imitation: { headTiltOffset: -45, backShoulder: -45, backKneeBase: -30, backKneeSpineDiv: 2 }, // control.py, Nybble
    initCmds: [], // g, G and z are toggles on this firmware: send nothing
    bodyFollow: false,
  },
```

- [ ] **Step 4: Run, expect PASS**

Run: `node --test tests/`
Expected: `ℹ pass 24`, `ℹ fail 0`. The schema test also checks the new entry (lengths, neutral within limits, imitation joint order).

- [ ] **Step 5: Commit**

```bash
git add app/robot-profiles.js tests/robot-profiles.test.mjs
git commit -m "Add classic Nybble (NyBoard) profile"
```

### Task 2: Bluetooth LE through the NyBoard JDY-23 dongle

**Files:**
- Create: `app/ble-uart.js`
- Create: `tests/ble-uart.test.mjs`
- Modify: `app/index.html:2346-2350` (constants), `:4948-4956` (`attachBle`), `:5243-5246` (`requestDevice`), and the import line next to `./robot-profiles.js`

- [ ] **Step 1: Write the failing tests** (`tests/ble-uart.test.mjs`)

```js
// tests/ble-uart.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { NORDIC_UART, JDY23_UART, BLE_OPTIONAL_SERVICES, openBleUart } from "../app/ble-uart.js";

const notFound = () => Object.assign(new Error("No such service"), { name: "NotFoundError" });
/** Fake BluetoothRemoteGATTServer: { [serviceId]: { [charId]: characteristic } }. */
function fakeServer(services) {
  return {
    async getPrimaryService(id) {
      const chars = services[id];
      if (!chars) throw notFound();
      return {
        async getCharacteristic(c) {
          if (!chars[c]) throw notFound();
          return chars[c];
        },
      };
    },
  };
}

test("Nordic UART: separate rx and tx", async () => {
  const rx = { id: "rx" }, tx = { id: "tx" };
  const link = await openBleUart(fakeServer({ [NORDIC_UART.service]: { [NORDIC_UART.rx]: rx, [NORDIC_UART.tx]: tx } }));
  assert.equal(link.kind, "nordic");
  assert.equal(link.rx, rx);
  assert.equal(link.tx, tx);
});

test("NyBoard JDY-23: one characteristic both ways", async () => {
  const ch = { id: "ffe1" };
  const link = await openBleUart(fakeServer({ [JDY23_UART.service]: { [JDY23_UART.char]: ch } }));
  assert.equal(link.kind, "jdy23");
  assert.equal(link.rx, ch);
  assert.equal(link.tx, ch);
});

test("Nordic wins when a device offers both", async () => {
  const link = await openBleUart(fakeServer({
    [NORDIC_UART.service]: { [NORDIC_UART.rx]: {}, [NORDIC_UART.tx]: {} },
    [JDY23_UART.service]: { [JDY23_UART.char]: {} },
  }));
  assert.equal(link.kind, "nordic");
});

test("no UART service rejects with NotFoundError", async () => {
  await assert.rejects(openBleUart(fakeServer({})), { name: "NotFoundError" });
});

test("an error other than NotFoundError is not hidden by the fallback", async () => {
  const server = { async getPrimaryService() { throw Object.assign(new Error("GATT down"), { name: "NetworkError" }); } };
  await assert.rejects(openBleUart(server), { name: "NetworkError" });
});

test("requestDevice may open both services", () => {
  assert.deepEqual(BLE_OPTIONAL_SERVICES, [NORDIC_UART.service, JDY23_UART.service]);
});
```

- [ ] **Step 2: Run, expect FAIL**

Run: `node --test tests/`
Expected: `tests/ble-uart.test.mjs` fails to load (`Cannot find module`); the 24 profile tests pass.

- [ ] **Step 3: Write `app/ble-uart.js`**

```js
// app/ble-uart.js
// BLE serial links Petoi boards use. Pure: takes a GATT server, no DOM.
// Same order as PetoiWebCoding connectBleSerial: Nordic UART first, then JDY-23.

/** ESP32 boards (Quaddle, Nybble Q, Bittle X). */
export const NORDIC_UART = {
  service: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  rx: "6e400002-b5a3-f393-e0a9-e50e24dcca9e", // app → robot
  tx: "6e400003-b5a3-f393-e0a9-e50e24dcca9e", // robot → app (notify)
};

/** NyBoard Bluetooth dongle (JDY-23, HM-10 style): one characteristic both ways. */
export const JDY23_UART = { service: 0xffe0, char: 0xffe1 };

export const BLE_OPTIONAL_SERVICES = [NORDIC_UART.service, JDY23_UART.service];

/** Connected GATT server → { kind: "nordic" | "jdy23", rx, tx }. */
export async function openBleUart(server) {
  const nordic = await server.getPrimaryService(NORDIC_UART.service).catch((e) => {
    if (e && e.name === "NotFoundError") return null;
    throw e;
  });
  if (nordic) {
    return {
      kind: "nordic",
      rx: await nordic.getCharacteristic(NORDIC_UART.rx),
      tx: await nordic.getCharacteristic(NORDIC_UART.tx),
    };
  }
  const jdy = await server.getPrimaryService(JDY23_UART.service);
  const ch = await jdy.getCharacteristic(JDY23_UART.char);
  return { kind: "jdy23", rx: ch, tx: ch };
}
```

- [ ] **Step 4: Run, expect PASS**

Run: `node --test tests/`
Expected: `ℹ pass 30`, `ℹ fail 0`.

- [ ] **Step 5: Use it in `app/index.html`**

Import, next to the `./robot-profiles.js` import:
```js
    import { BLE_OPTIONAL_SERVICES, JDY23_UART, openBleUart } from "./ble-uart.js";
```

Delete the three constants and their comment (`app/index.html:2347-2350`):
```js
    /** Nordic UART, same link as PetoiWebCoding BLE. */
    const BLE_UART_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
    const BLE_UART_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
    const BLE_UART_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
```

In `attachBle`, replace:
```js
          const service = await server.getPrimaryService(BLE_UART_SERVICE);
          const rx = await service.getCharacteristic(BLE_UART_RX);
          const tx = await service.getCharacteristic(BLE_UART_TX);
```
with:
```js
          const { rx, tx } = await openBleUart(server); // Nordic UART, or the NyBoard's JDY-23
```
and change its doc comment line `Nordic UART. requestDevice() must already have run in the click handler.` to `Nordic UART or JDY-23 (NyBoard). requestDevice() must already have run in the click handler.`

In the Bluetooth click handler's `requestDevice`, replace:
```js
          filters: names.map((namePrefix) => ({ namePrefix })),
          optionalServices: [BLE_UART_SERVICE],
```
with:
```js
          // "Petoi" also matches the NyBoard dongle's "PetoiBLE-xxxx"; the service filter catches renamed dongles.
          filters: [...names.map((namePrefix) => ({ namePrefix })), { services: [JDY23_UART.service] }],
          optionalServices: BLE_OPTIONAL_SERVICES,
```

- [ ] **Step 6: Check.** `grep -n "BLE_UART_" app/index.html` prints nothing. Extract the module script to `/private/tmp/claude-502/s/362368373083/scratchpad/page.mjs` and run `node --check` on it. `node --test tests/`: 30 pass.

- [ ] **Step 7: Commit**

```bash
git add app/ble-uart.js tests/ble-uart.test.mjs app/index.html
git commit -m "Bluetooth LE: fall back to the NyBoard JDY-23 dongle (0xFFE0)"
```

### Task 3: Docs

**Files:**
- Modify: `README.md:137` (FAQ "Which robots does it work with?")
- Modify: `app/index.html` en help (after the line "The robot model is detected when you connect over USB or Bluetooth…") and zh help (after "通过 USB 或蓝牙连接时会自动识别机器人型号…")

- [ ] **Step 1: README FAQ.** Replace the sentence "Classic Nybble (NyBoard) and Bittle aren't supported yet, and we'd welcome a pull request that adds them (see "Adding a robot")." with:

```md
**Classic Nybble on the NyBoard (experimental)** works the same way, over USB or the NyBoard Bluetooth dongle. Bittle isn't supported yet, and we'd welcome a pull request that adds it (see "Adding a robot").
```

- [ ] **Step 2: Help text.** One item after the detection line in each language:

en:
```js
          "<li>Classic Nybble (NyBoard): connect by USB, or with Bluetooth pick the dongle named like <i>PetoiBLE-3671</i>.</li>" +
```
zh:
```js
          "<li>经典版 Nybble（NyBoard）：用 USB 连接，或用蓝牙选择名称类似 <i>PetoiBLE-3671</i> 的蓝牙模块。</li>" +
```

- [ ] **Step 3: Check.** `node --test tests/` (30 pass) and `node --check` on the extracted script.

- [ ] **Step 4: Commit**

```bash
git add README.md app/index.html
git commit -m "docs: classic Nybble in README and help"
```

### Task 4: Hardware check (Kai)

- [ ] **Quaddle on Bluetooth (regression):** still connects through Nordic UART; `Sent z1`, `Sent gb`.
- [ ] **Classic Nybble on USB:** the console shows `Robot: Nybble (detected)` and no `Sent z1`/`Sent gb`. The board resets when the port opens; detection should still catch the boot banner or the second `?`.
- [ ] **Classic Nybble on Bluetooth LE** (`PetoiBLE-xxxx`): Chrome lists it, it connects, `Robot: Nybble (detected)`. Then move in Elbow & Knee mode and watch for joints that jump, stall or go wrong: that would mean the 22-byte `I` frame is being cut (see Decisions).
- [ ] **Classic Nybble on Bluetooth serial** (paired `Petoi-xxxx`): pick it in the USB/serial port chooser; detection as above.
- [ ] **Elbow & Knee mode:** head pan and tilt, front shoulders and knees, back legs on torso twist. Note each direction and the left/right rule.
- [ ] **Finger mode:** index fingers move the shoulders, middle fingers the knees; note the signs.
- [ ] **Gyro balance on:** does it fight the `I` commands?

## Known gaps

- A cut `I` frame on Bluetooth LE (5 ms serial gap) is unverified (see Decisions).
- Head tilt range and left/right, as for Nybble Q.
- Finger mode joint signs are unverified.
- Older NyBoard V0_x boards run at 57600 baud; the app uses 115200 only.
