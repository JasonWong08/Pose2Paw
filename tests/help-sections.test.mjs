// tests/help-sections.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ROBOT_PROFILES as P, TRACK_MODES, helpSectionKeys } from "../app/robot-profiles.js";
import { SUPPORTED_LANGS } from "../app/i18n.js";

const C = ["helpConnectHtml", "helpModesHtml"];
// Profiles without the ultrasonic-off init command, so these cases hold whatever initCmds a profile gets.
const noXu = (p) => ({ ...p, initCmds: (p.initCmds || []).filter((c) => c.label !== "Xu") });

test("helpSectionKeys: Connecting and Modes first, then the body modes", () => {
  assert.deepEqual(helpSectionKeys("elbow", P.quaddle), [...C, "helpModeElbowHtml", "helpMultiPlayerHtml"]);
  assert.deepEqual(helpSectionKeys("eye", P.quaddle), [...C, "helpModeEyeHtml"]);
  assert.deepEqual(helpSectionKeys("upper", noXu(P.nybbleQ)), [...C, "helpModeUpperHtml"]);
});

test("helpSectionKeys: Finger modes add head / tail / Mirror only where the robot has them", () => {
  // Quaddle: no fingerHead, no fingerTail → no extras, no Mirror (button hidden too).
  assert.deepEqual(helpSectionKeys("finger", P.quaddle), [...C, "helpModeFingerHtml"]);
  assert.deepEqual(helpSectionKeys("fingerStep", P.quaddle), [...C, "helpModeFingerStepHtml"]);
  // Nybble Q: pan + tilt head, thumb tail.
  assert.deepEqual(helpSectionKeys("finger", noXu(P.nybbleQ)), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpMirrorHtml",
  ]);
  // Finger Step pairs on hands alone: no head-wait note.
  assert.deepEqual(helpSectionKeys("fingerStep", noXu(P.nybbleQ)), [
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

test("helpSectionKeys: ultrasonic note right after Connect only when initCmds turn the sensor off (Xu)", () => {
  const withXu = { ...P.nybbleQ, initCmds: [{ token: "Xu", params: [], label: "Xu" }] };
  assert.deepEqual(helpSectionKeys("fingerStep", withXu), [
    "helpConnectHtml", "helpUltrasonicOffHtml", "helpModesHtml",
    "helpModeFingerStepHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpMirrorHtml",
  ]);
  assert.ok(!helpSectionKeys("finger", { ...P.quaddle, initCmds: [{ token: "g", params: ["b"], label: "gb" }] }).includes("helpUltrasonicOffHtml"));
  assert.ok(!helpSectionKeys("finger", { ...P.quaddle, initCmds: undefined }).includes("helpUltrasonicOffHtml"));
});

test("helpSectionKeys: unknown mode → only the shared sections", () => {
  assert.deepEqual(helpSectionKeys("nope", P.quaddle), C);
});

// Round trip through the real consumer's tables: t(key) in app/index.html reads app/i18n/<lang>.json.
test("every help key is in every language file; helpBodyHtml is gone", () => {
  const keys = new Set();
  const fakeXu = { ...P.nybbleQ, initCmds: [{ token: "Xu", params: [], label: "Xu" }] };
  for (const p of [...Object.values(P), fakeXu]) for (const m of TRACK_MODES) for (const k of helpSectionKeys(m, p)) keys.add(k);
  assert.equal(keys.size, 14);
  for (const lang of SUPPORTED_LANGS) {
    const tb = JSON.parse(fs.readFileSync(new URL(`../app/i18n/${lang}.json`, import.meta.url), "utf8"));
    for (const k of keys) assert.ok(typeof tb[k] === "string" && tb[k].trim(), `${lang}.${k} missing`);
    assert.ok(!("helpBodyHtml" in tb), `${lang}.helpBodyHtml still present`);
  }
  const html = fs.readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  assert.ok(!/\bhelpBodyHtml\b/.test(html), "helpBodyHtml still referenced in index.html");
});
