// tests/help-sections.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ROBOT_PROFILES as P, TRACK_MODES, helpSectionKeys } from "../app/robot-profiles.js";
import { SUPPORTED_LANGS } from "../app/i18n.js";

const C = ["helpConnectHtml", "helpModesHtml"];
// Profiles without init commands (Xu, gb add notes of their own), so these cases hold whatever initCmds a profile gets.
const bare = (p) => ({ ...p, initCmds: [] });

test("helpSectionKeys: Connecting and Modes first, then the body modes", () => {
  assert.deepEqual(helpSectionKeys("elbow", bare(P.quaddle)), [...C, "helpModeElbowHtml", "helpMultiPlayerHtml"]);
  assert.deepEqual(helpSectionKeys("eye", bare(P.quaddle)), [...C, "helpModeEyeHtml"]);
  assert.deepEqual(helpSectionKeys("upper", bare(P.nybbleQ)), [...C, "helpModeUpperHtml"]);
});

test("helpSectionKeys: Finger modes add head / tail / Mirror only where the robot has them", () => {
  // Quaddle: no fingerHead, no fingerTail → no extras, no Mirror (button hidden too).
  assert.deepEqual(helpSectionKeys("finger", bare(P.quaddle)), [...C, "helpModeFingerHtml"]);
  assert.deepEqual(helpSectionKeys("fingerStep", bare(P.quaddle)), [...C, "helpModeFingerStepHtml"]);
  // Nybble Q: pan + tilt head, thumb tail.
  assert.deepEqual(helpSectionKeys("finger", bare(P.nybbleQ)), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpHeadTailToggleHtml", "helpMirrorHtml",
  ]);
  // Finger Step pairs on hands alone: no head-wait note.
  assert.deepEqual(helpSectionKeys("fingerStep", bare(P.nybbleQ)), [
    ...C, "helpModeFingerStepHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpHeadTailToggleHtml", "helpMirrorHtml",
  ]);
  // Classic Nybble: same head and tail as Nybble Q.
  assert.deepEqual(helpSectionKeys("finger", bare(P.nybble)), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpHeadTailToggleHtml", "helpMirrorHtml",
  ]);
  // Bittle / Bittle X: pan only.
  assert.deepEqual(helpSectionKeys("fingerStep", bare(P.bittle)), [...C, "helpModeFingerStepHtml", "helpFingerHeadPanHtml", "helpHeadTailToggleHtml", "helpMirrorHtml"]);
  assert.deepEqual(helpSectionKeys("finger", bare(P.bittleX)), [
    ...C, "helpModeFingerHtml", "helpFingerHeadWaitHtml", "helpFingerHeadPanHtml", "helpHeadTailToggleHtml", "helpMirrorHtml",
  ]);
});

test("helpSectionKeys: ultrasonic note right after Connect only when initCmds turn the sensor off (Xu)", () => {
  const withXu = { ...P.nybbleQ, initCmds: [{ token: "Xu", params: [], label: "Xu" }] };
  assert.deepEqual(helpSectionKeys("fingerStep", withXu), [
    "helpConnectHtml", "helpUltrasonicOffHtml", "helpModesHtml",
    "helpModeFingerStepHtml", "helpFingerHeadPanTiltHtml", "helpFingerTailHtml", "helpHeadTailToggleHtml", "helpMirrorHtml",
  ]);
  assert.ok(!helpSectionKeys("finger", { ...P.quaddle, initCmds: [{ token: "g", params: ["b"], label: "gb" }] }).includes("helpUltrasonicOffHtml"));
  assert.ok(!helpSectionKeys("finger", { ...P.quaddle, initCmds: undefined }).includes("helpUltrasonicOffHtml"));
});

test("helpSectionKeys: balance note (and what a restart does) after Connect / ultrasonic when initCmds turn balancing off (gb)", () => {
  const gbXu = { ...P.nybbleQ, initCmds: [{ token: "g", params: ["b"], label: "gb" }, { token: "X", params: [], text: "Xu", label: "Xu" }] };
  assert.deepEqual(helpSectionKeys("eye", gbXu).slice(0, 4), ["helpConnectHtml", "helpUltrasonicOffHtml", "helpBalanceOffHtml", "helpModesHtml"]);
  assert.deepEqual(helpSectionKeys("eye", bare(P.quaddle)).includes("helpBalanceOffHtml"), false);
  // The real Nybble Q profile sends gb and Xu on connect, so its help carries both notes.
  assert.deepEqual(helpSectionKeys("finger", P.nybbleQ).slice(0, 4), ["helpConnectHtml", "helpUltrasonicOffHtml", "helpBalanceOffHtml", "helpModesHtml"]);
});

test("helpSectionKeys: unknown mode → only the shared sections", () => {
  assert.deepEqual(helpSectionKeys("nope", bare(P.quaddle)), C);
});

// Round trip through the real consumer's tables: t(key) in app/index.html reads app/i18n/<lang>.json.
test("every help key is in every language file; helpBodyHtml is gone", () => {
  const keys = new Set();
  const fakeXu = { ...P.nybbleQ, initCmds: [{ token: "Xu", params: [], label: "Xu" }] };
  for (const p of [...Object.values(P), fakeXu]) for (const m of TRACK_MODES) for (const k of helpSectionKeys(m, p)) keys.add(k);
  assert.equal(keys.size, 16);
  for (const lang of SUPPORTED_LANGS) {
    const tb = JSON.parse(fs.readFileSync(new URL(`../app/i18n/${lang}.json`, import.meta.url), "utf8"));
    for (const k of keys) assert.ok(typeof tb[k] === "string" && tb[k].trim(), `${lang}.${k} missing`);
    assert.ok(!("helpBodyHtml" in tb), `${lang}.helpBodyHtml still present`);
  }
  const html = fs.readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  assert.ok(!/\bhelpBodyHtml\b/.test(html), "helpBodyHtml still referenced in index.html");
});
