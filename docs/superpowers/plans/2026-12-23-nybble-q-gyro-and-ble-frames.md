# Nybble Q: gyro reactions off, Bluetooth `I` frames in one write

**Goal:** Stop Nybble Q from stepping by itself, and stop cut `I` commands over Bluetooth.

**Branch:** `feature/nybble-q` (PR #5). Then rebase `feature/nybble-classic` onto it.

## Evidence (Kai's Bluetooth log, 2026-12-23)

- After the app's `I` commands, the firmware prints `MCU: …` and runs `bkF`, `wkF`, `wkL` or `knock`, then `up`. These are the IMU "pushed"/"knocked" reactions in `dealWithExceptions()` (`OpenCatEsp32-Quadruped-Robot` `origin/main` `6f7c226`, `src/reaction.h:70-130`). They run only while `gyroBalanceQ` is true (on by default, `src/OpenCat.h:465`). A `knock` also happened 80 s after the last command, with no `I` sent.
- `�` then `Undefined token!` and a lone `~`: the 22-byte Nybble Q `I` frame goes out as two BLE writes (20 + 2). `readBle()` runs a command once 10 ms pass without a new write (`src/bleUart.h:76-86`, `SERIAL_TIMEOUT 10`). When the 2-byte write comes later, the firmware runs a cut frame (last angle missing) and reads the leftover bytes as a new token.
- No `Z` in the log and none of the random-mind skills (`iRand`, `ksit`, `kscrh`, `ksnf`, `kx`): random mind is off.

## Correction

The Nybble Q plan said `g` is a toggle on this firmware, so `initCmds` was `[]`. Only a bare `g` toggles. `gb` sets `gyroBalanceQ = false` (`src/reaction.h:572-580`, `C_GYRO_BALANCE_OFF 'b'`, `src/OpenCat.h:322`). Quaddle already sends it.

## Changes

1. **`nybbleQ.initCmds = [gb]`.** Sent on connect and when Nybble Q is picked in the Robot menu. No `z`: that is a toggle and random mind is off by default.
   - Limit: after `rest`/`d`/calibrate, the next command turns balance back on (`src/reaction.h:368-374`). The app never sends those; a manual `rest` from the serial box or another app brings the reactions back until reconnect.
2. **`splitIFrame(bytes, maxLen)`** in `app/robot-profiles.js`: an `I` frame longer than `maxLen` becomes several `I` frames of at most `maxLen` bytes, pairs split evenly (Nybble Q: 5 + 5 joints, 12 bytes each). Anything else passes through unchanged. The BLE writer (`_createBleWriter`) sends each frame as its own write. USB and Wi-Fi are unchanged; Quaddle's 10-byte frame is unchanged.
   - Unverified (hardware): if frame 2 arrives before `readBle()` has taken frame 1, `onWrite` appends it to the same buffer. The joined bytes read as pairs: frame 1's pairs, then `~`,`I` (joint 126, ignored, `reaction.h:1078`), then frame 2's pairs, so every joint still lands.
3. **Classic Nybble** gets change 2 through the rebase. Its firmware has no `gb` (only the `G` toggle), so its gyro reactions stay on: known gap.

## Tests (`tests/robot-profiles.test.mjs`)

- Nybble Q `initCmds` encode to exactly `["gb"]`.
- Nybble Q pose frame → `splitIFrame(…, 20)`: every frame starts `I`, ends `~`, is ≤ 20 bytes; decoding all frames (same `decodeI` as the firmware round-trip tests) gives back the original pairs in order.
- Quaddle's frame and a text command (`gb\n`) pass through as one unchanged array.

Expected: `node --test tests/` all pass; `node --check` on the extracted module script.

## Hardware check (Kai)

- Bluetooth: console shows `Sent gb`; serial log shows `g`; no `bkF`/`wkF`/`knock` while imitating; no `Undefined token!`.
- Bump the table: no `knock` reaction.
