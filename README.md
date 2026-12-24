# Pose2Paw: Control a Robot Dog With Your Body, Fingers or Face (Physical AI Demo)

**Webcam pose control for the Quaddle robot dog, [Nybble Q](https://www.petoi.com/products/petoi-nybble-q-robot-cat?utm_source=github&utm_medium=readme&utm_campaign=camwalkinggame), a robot cat, and Bittle / Bittle X (experimental), all built on [OpenCat](https://github.com/PetoiCamp/OpenCat), running in your browser.** On Quaddle, your elbows and knees (or two fingers on each hand) drive the four leg joints in real time, so you can make it walk, trot, bound and race. On Nybble Q (experimental), your fingers drive its legs, its head follows yours, and your left thumb swings its tail. Connect by Bluetooth, USB or Wi-Fi. No robot code, no controller, no cloud: the computer vision runs on your own computer.

A hands-on physical AI demo for classrooms, makerspaces and exhibitions, by [Petoi](https://www.petoi.com/?utm_source=github&utm_medium=readme&utm_campaign=camwalkinggame).

[![A seated person moves their arms and knees in front of a laptop webcam, the app draws their skeleton, and the Quaddle robot dog walks forward and switches to a tripod gait](media/hero-body-tracking.gif)](https://www.youtube.com/watch?v=8U3mROh88vQ)

## Demo videos

| Video | What it shows |
|---|---|
| [Physical AI: Teach Robot Dog How to Walk, Race (Pose-Controlled Teleoperation)](https://www.youtube.com/watch?v=8U3mROh88vQ) | Body tracking: from wriggling to first steps, then gaits, racing and stunts. |
| [Finger-control Mini Robot Dog Quaddle](https://youtu.be/kbk8TnLfSDU) | Finger tracking: index fingers drive the front legs, middle fingers the back legs. |
| [Quaddle's First Field Test: Robot Dog Learning from Kids](https://youtu.be/JRcUbzh_atc?t=6) | Kids at the Silicon Valley Robotics Fair make Quaddle copy their moves, no instructions needed. |
| [Finger-Controlled Mini Robot Dog at Maker Faire Bay Area](https://youtube.com/shorts/2mOocKeKqsA?t=9) | A kid learns "magic fingers" at a crowded booth. |

## Ways to control the robot

| Mode | Quaddle | Nybble / Nybble Q | Bittle / Bittle X |
|---|---|---|---|
| Finger Tracking | ✓ legs | ✓ legs, head (left/right + up/down), tail on Nybble Q | ✓ legs, head (left/right only) |
| Finger Step | — (not tested) | ✓ legs, head (left/right + up/down), tail on Nybble Q | ✓ legs, head (left/right only) |
| Elbow & Knee Tracking | ✓ | — | — |
| Body Follow | ✓ | — | — |
| Upper Body Tracking | — | hidden for now | — |

The mode buttons for modes the selected robot doesn't support are greyed out.

### 1. Elbow & Knee Tracking (full body, Quaddle)

Stand in front of the webcam. Your left and right elbows and knees map to the robot's four leg joints. The app reads each limb's 3D angle from the side (sagittal pitch), not its flat angle on the camera image. Moving your limbs in the right rhythm makes the robot walk, which turns gait coordination into something you feel, not a formula.

### 2. Upper Body Tracking (Nybble family, hidden for now)

**Hidden in the app since 2026-12-23:** too unstable on Nybble Q. The code stays; to show it again, add `"upper"` to a profile's `modes`. What follows describes it as built.

For Nybble Q and classic Nybble, which use it in place of Elbow & Knee Tracking. Your head turns and tilts the robot's head, your arms move its front legs, and twisting your torso moves its back legs. Ported from [OpenCat-Imitation](https://github.com/PetoiCamp/OpenCat-Imitation).

To start, stand or sit facing the camera with your head, shoulders and hips in view (knees aren't needed). When the app has found your head it draws a ring around it. Then raise both elbows above your shoulders and hold through 3-2-1.

At READY, Nybble sits up on its back legs, as in the original. Its back legs stay its base, while its head, front legs and spine follow you. The app sends the original's `prepare` skill, turns gyro balance off, and flashes the eyes blue. Like the original, it flips your image first, so the robot moves like your reflection. **🧍 Stand**, or leaving the mode, stands it back up.

Porting notes. These follow `control.py`: 3D landmarks, confidence 0.5, a 2° deadband per angle, and sending only when the angles change by more than 3 overall. These differ from it:
- the head-tilt deadband compares tilt with tilt (the original compares it with pan);
- angles are clamped to the firmware limits;
- one person is paired per robot;
- the pose model is MediaPipe `lite` (the original defaults to BlazePose `heavy`).

### 3. Finger Tracking (all robots)

Made for crowded events, where several people in view confuse full-body tracking. The app watches only your hands, plus your face on robots with a head (the Nybble and Bittle families).

[![Two hands make V signs in front of a webcam: index fingers move Quaddle's front legs and middle fingers its back legs; then visitors at an event steer Quaddle along a cardboard box track](media/finger-tracking.gif)](https://youtu.be/kbk8TnLfSDU)

**To start:** hold up both hands, palms to the camera, in a V sign (index and middle fingers up), and hold through 3-2-1. On robots with a head, face the camera too: the countdown waits until the app has found your head (unless **🙂 Head & tail** is off).

**What moves what:**

| You move | Quaddle | Nybble Q | Classic Nybble | Bittle / Bittle X |
|---|---|---|---|---|
| Index fingers | front legs | front legs | front legs | front legs |
| Middle fingers | back legs | back legs | back legs | back legs |
| Head: turn left or right | — | head turns | head turns | head turns |
| Head: look up or down | — | head nods | head nods | — |
| Head: tilt toward a shoulder | — | head turns a little that way | head turns a little that way | head turns a little that way |
| Left thumb: out or tucked in | — | tail swings | — | — |

Each hand drives the legs on its own side. Bend and straighten your fingers in rhythm and the robot walks, trots or bounds.

**Good to know:**
- Your head's up/down and side tilt at READY count as level, and your thumb at READY as tail centred; left/right is measured from facing the camera. Get ready with your thumb halfway out so the tail can swing both ways.
- The robot's head moves like your reflection.
- On screen, the app marks your head with a line between your ears and a ring on your nose, and colours your left thumb orange.
- If your face or thumb drops out of view, the head or tail holds still; your fingers keep driving the legs.
- Press **🧍 Stand** to get the robot back in its standing position; do the start step again to take control.
- Press **🪞 Mirror** to switch mirroring off: the head and tail then turn the same way you do instead of like your reflection. The setting is kept after a reload.
- Press **🙂 Head & tail** (classic Nybble and the Bittle family: **🙂 Head**) to switch head and tail following off: they stay centred, the legs keep following, and Finger Tracking pairs on your hands alone. The setting is kept after a reload.
- Nybble Q's head and tail settings are first guesses. If they move the wrong way or too little, see Troubleshooting.

### Finger Step (Nybble, Nybble Q, Bittle, Bittle X)

**Finger Step** on the mode dial uses the same hands, but each leg is either up or down. Bend a finger down (past about 40% of its range, for 3 frames) and its leg lifts forward to a high step; straighten it (below about 35%) and the leg lands. In between, the leg stays as it is.

- Hands alone are enough to start; the head follows once the app sees it, with steadier, slower smoothing than Finger Tracking.
- The thumb, tail, 🧍 Stand, 🪞 Mirror and 🙂 Head & tail work as in Finger Tracking.
- The lift poses were checked on Nybble Q and Bittle X; classic Nybble and Bittle lift poses are untested.

### 4. Body Follow (Quaddle)

The robot reacts to where you are: its eyes follow you, it leans toward you, and with **Step** turned on it walks toward you as you approach and backs away as you retreat. Needs current robot firmware; the in-app Help has a pre-demo check.

## Quick start

1. Clone or [download](https://github.com/PetoiCamp/Pose2Paw/archive/refs/heads/main.zip) this repository.
2. Run the launcher for your computer from the top-level folder:

| OS | Launch |
|----|--------|
| macOS | Double-click **`AutorunMac.command`** (uses built-in `python3`) |
| Windows | Double-click **`AutorunWin.bat`** (calls `scripts\AutorunWin.ps1`, **no Python**) |
| Linux | Run **`./AutorunLinux.sh`** (uses `python3`; opens Chrome) |

3. Make sure the page opens in **Chrome**. Click **Open Camera** and allow camera access.
4. Connect your robot (next section), then follow the on-screen prompts to get ready.
5. Give the robot room so it can't walk off the table. A long rectangular box makes a good track.
6. **🧍 Stand** gets the robot back in its standing position at any time: use it when a session leaves the legs (or Nybble Q's head and tail) in an odd pose, or before the next person takes over. It also pauses tracking, so the robot stays standing until you do the start step again.

Web files live under **`app/`** so you do not double-click `index.html` by mistake. Keep the server window open while demoing.

Windows opens `http://127.0.0.1:8080/` (IPv4) to avoid `localhost` → `::1` connection refused.

Manual equivalent (any OS with Python):

```bash
cd app
python3 -m http.server 8080 --bind 127.0.0.1
# open http://127.0.0.1:8080
```

The manual server can't save event photos (that needs the launcher's `scripts/demo_server.py`); everything else works.

If Safari shows *HTTPS-Only* / `WebKitErrorDomain:305`, switch to Chrome, or turn off Safari → Settings → Privacy → **HTTPS-Only Mode**.

## Connect your robot

| Method | How | Notes |
|---|---|---|
| Bluetooth (recommended) | **Bluetooth** button; Chrome finds a nearby Petoi robot and asks for permission, no system pairing needed. Classic Nybble and Bittle (NyBoard) need the PetoiBLE dongle | Faster than Wi-Fi for live control. Disconnect it before switching to Wi-Fi. A robot takes one Bluetooth connection at a time, so disconnect any other tab first. |
| USB (most reliable) | Plug a USB cable into the robot's USB port, then click **USB** in the top bar (or **🔌 Connect USB** in the Serial Monitor). In Chrome's list pick **USB Single Serial**; on a Mac it may be listed twice: pick the one without `modem` in its name (`cu.wchusbserial…`) | Also used for setup: query the robot's IP, send Wi-Fi credentials, send manual commands. |
| Wi-Fi | Type the IP in **Robot IP** and click **Wi-Fi Connect**. First time: with USB plugged in, Wi-Fi Connect asks the robot for its IP; if nothing connects, the Wi-Fi Connect dialog opens (**Connect WiFi** sends your network name and password, **Query IP**, **Connect IP**) | Needs a 2.4 GHz network. Pose control over WebSocket. Previously used IPs reconnect automatically. |

After connecting, check the **Robot** menu. On USB and Bluetooth the app asks the robot which model it is; if it can't tell, it keeps the menu's choice, so pick your robot there yourself.

## Troubleshooting

- **Finger Tracking won't get ready or stops responding:** cover the camera with your finger for about 2 seconds. Losing the hands restarts the ready step; then hold both hands up again.
- **Nybble / Bittle's head or Nybble Q's tail moves the wrong way, or too little:** flip `panSign`, `tiltSign` or `tailSign`, or change the gains, in `app/robot-profiles.js`, then reload the page.
- **Robot heads for the edge:** give it more room, or run it inside a long rectangular box. With **Step** on in Body Follow, put a barrier at the table edge first.

## Two players, two robots

Up to 2 people. One person controls every connected robot. With 2 people and 2 robots, the screen splits in two and each person controls their own robot.

## Privacy

Camera frames are processed in the page only. No image, landmark or face data is stored, logged or sent anywhere.

## Offline / exhibition

MediaPipe WASM + the pose model are vendored under `app/vendor/mediapipe/`, so the app works without internet.

The page **prefers the local** pose model. On the setup screen:

- **Update model** / **Use downloaded** — CDN download into the browser Cache API, or switch back without re-download
- **Use local** — bundled file (keeps any downloaded copy for later)

WASM / MediaPipe JS stay under `app/vendor/` (re-pack if you need to bump the package):

```bash
./scripts/download-mediapipe.sh
```

## How it works: physical AI in a browser

Webcam → [MediaPipe](https://ai.google.dev/edge/mediapipe) pose or hand landmarks (in the browser) → joint angles → OpenCat joint commands → the robot over USB, Bluetooth or Wi-Fi.

Physical AI is AI that perceives the real world and acts in it through a body. Here, an on-device computer vision model perceives your body or hands, and a real robot dog moves in response. You stay in control (pose-based teleoperation), so it's a gentle first step: students watch the perception side work live, and feel the control side, coordinating four joints into a gait, with their own bodies.

## Adding a robot

1. Add an entry to `ROBOT_PROFILES` in `app/robot-profiles.js`:

```js
{
  id: "nybbleQ",                 // key in ROBOT_PROFILES, stored in localStorage
  label: "Nybble Q",             // Robot menu text
  models: ["Nybble Q"],          // exact firmware MODEL lines that select this profile
  jointIds: [...],               // joints this robot is sent, in the order of every values array
  neutral: [...],                // resting angle per jointIds entry
  limits: [[lo, hi], ...] | null,// per jointIds entry; null = ±125 only
  gaitJoints: [a, b, c, d],      // joints driven by Elbow & Knee's 4-value ±25° gait output
                                 //   [L-Elbow, R-Elbow, R-Knee, L-Knee]
  gaitSigns: [1, 1, 1, 1],       // ±1 per gaitJoints entry; -1 reverses that leg's swing
  fingerLift: [                  // required: Finger Step 0..1 lift target per leg [LF, RF, RB, LB]
    { 8: 59, 12: 13 }, ...       // joint id → lifted pose angle (ground = profile neutral)
  ],
  modes: ["elbow", "upper", "finger", "fingerStep", "eye"], // allowed tracking modes (TRACK_MODES); others are greyed out
  imitation: { headTiltOffset, backShoulder, backKneeBase, backKneeSpineDiv } | null,
  fingerHead: { panJoint, tiltJoint, panGain, rollGain, tiltGain, panSign, tiltSign, visMin }, // optional: Finger mode head follow; tiltJoint null = pan only
  fingerTail: { joint, gain, range, deadzone, tailSign },                // optional: Finger mode left thumb → tail
  initCmds: [{ token, params, label }], // sent after connect
}
```

2. Use the firmware's exact `MODEL` string in `models`, from its `OpenCat.h`. The app sends `?` on USB and Bluetooth connect and picks the profile from the reply. Over Wi-Fi, pick it in the Robot menu.
3. Run `node --test tests/`. The schema test checks every entry.
4. If the robot needs a new body-pose mapping, add a mode to `TRACK_MODES` in `app/robot-profiles.js`, a controller for it to `POSE_CONTROLLERS` in `app/index.html`, a button to the mode dial, and the mode to the profile's `modes`. `"elbow"` (Quaddle) and `"upper"` (Nybble Q, Nybble) exist so far. `"upper"` needs `jointIds` to be exactly `[0, 1, 8, 9, 10, 11, 12, 13, 14, 15]`, and its arm and neck offsets (60, 75) are Nybble's and are written into `app/robot-profiles.js`. A robot with other joints or offsets (Bittle X, for example) needs its own mapping or more `imitation` constants.
5. Add a test block for the robot in `tests/robot-profiles.test.mjs`.

In Elbow & Knee mode, each of the 4 `gaitJoints` swings ±25° around its `neutral` value, so pick `neutral` as the centre of the motion you want. Finger Tracking uses the same ±25° swing around `neutral`. In Finger Step, each leg switches between `neutral` (ground) and the profile's `fingerLift` target (walking max-lift pose) using the per-leg hysteresis state machine.

## FAQ

**Do I need to write code?** No. Open the page, connect the robot and move.

**Which robots does it work with?** [Quaddle](https://www.petoi.com/pages/quaddle-educational-robot-kit?utm_source=github&utm_medium=readme&utm_campaign=camwalkinggame). The mapping is written for Quaddle's four leg joints, one per elbow and knee. **[Nybble Q](https://www.petoi.com/products/petoi-nybble-q-robot-cat?utm_source=github&utm_medium=readme&utm_campaign=camwalkinggame) (experimental)** also works, in Finger mode: index fingers move the front legs, middle fingers the back legs, its head follows yours and your left thumb swings its tail. (An Upper Body mode ported from [OpenCat-Imitation](https://github.com/PetoiCamp/OpenCat-Imitation) is built but hidden.) Elbow & Knee and Body Follow are Quaddle-only. **Classic Nybble on the NyBoard (experimental)** gets the Finger mode legs and head (no tail), over USB or the NyBoard Bluetooth dongle. **Bittle** and **Bittle X (experimental)** get the Finger mode legs and left/right head turning; only Bittle X's Finger Step legs have been checked on a robot. The Nybble Q profile in `app/robot-profiles.js` is the closest example to copy. (Our earlier [OpenCat Imitation demo](https://docs.petoi.com/applications/opencat-imitation-tutorial), which had Nybble imitate human body movements, is legacy code and no longer maintained.)

**Which browsers work?** Chrome (it uses Web Serial and Web Bluetooth). We haven't tested other browsers.

**Does it need internet?** No. The pose model and MediaPipe are bundled.

**Which languages does the app support?** English, 中文, Français, Español, 日本語 and 한국어. Pick one from the menu at the top right; on the first visit the app follows your browser's language. The French, Spanish, Japanese and Korean texts are drafts, so corrections are welcome as pull requests to `app/i18n/<lang>.json`.

**Is this physical AI?** It's an entry-level physical AI demo: AI computer vision perceives a person, and a physical robot acts on it in real time. The robot doesn't plan on its own; you are the controller.

**How do you teach a robot new movements without writing code?** Move your own body. Each elbow or knee drives one of Quaddle's legs, so you invent a movement by doing it, and the robot copies it as you go.

**How do quadruped robots walk?** By moving their legs in a timed pattern. In a walk, three feet stay on the ground while one leg swings (a tripod gait). In a trot, diagonal legs move together. In a bound, the front pair moves, then the back pair. Here you can find those patterns yourself: Quaddle has one joint per leg, so the timing is all yours. [OpenCat](https://github.com/PetoiCamp/OpenCat) is the open-source framework behind Petoi's built-in gaits.

**How can students learn AI hands-on, not just in a simulator?** This demo pairs AI computer vision with a real robot on a real table, so students see what a simulator hides: feet slipping, the robot tipping, a gait that works in theory but not on the floor.

**Can I train my robot with my poses?** Yes. Every movement you make is a demonstration: you work out the joint timing for a gait, and the robot follows it in real time. Live control itself is pose-based teleoperation; your movements drive the robot directly, which makes it a quick way to feel what multi-joint gaits take.

## Credits

Created by Rongzhong Li and Kai Mai at [Petoi](https://www.petoi.com/?utm_source=github&utm_medium=readme&utm_campaign=camwalkinggame). Prototyped with AI-assisted coding.

## License

[MIT](LICENSE) © 2026 Petoi LLC.

Third-party: MediaPipe Tasks Vision 0.10.18 and the bundled pose model under
`app/vendor/mediapipe/` are Apache-2.0, © Google LLC. Full text:
[`app/vendor/mediapipe/LICENSE`](app/vendor/mediapipe/LICENSE).
