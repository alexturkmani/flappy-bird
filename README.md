# Flappy Bird 3D

A complete 3D take on Flappy Bird that runs in any modern browser. There is no build step and nothing to install.

**Play:** open `index.html`, or serve the folder with any static host (GitHub Pages works as is).

## What is in it

- **Four modes:** Classic, Adventure (power-ups, moving pipes), Expert, Zen
- **Four worlds:** Meadow, Canyon, Snow peaks, Night city, plus Journey, which travels through them all
- **Three cameras:** angled, side, and chase from behind the bird
- **Nine birds** to unlock with coins, five power-ups, four medals, twelve trophies
- Synthesised music and sound, saved progress, pause with countdown, settings, keyboard, touch and gamepad

| Action | Input |
| --- | --- |
| Flap | Tap, click, Space, W, Up, gamepad A |
| Pause | P or Esc |
| Camera / Restart / Sound | C / R / M |

## Code

| File | Role |
| --- | --- |
| `js/config.js` | All tuning: modes, worlds, birds, power-ups, trophies |
| `js/sim.js` | Game rules, fixed 120 Hz step, no rendering or DOM |
| `js/bird.js` | The nine birds: sculpting, plumage and animation |
| `js/models.js` | Scenery, coins and power-ups, built in code |
| `js/stage.js` | Rendering, cameras, particles, world changes |
| `js/ui.js` | Menus and HUD |
| `js/audio.js` | Music and sound synthesis |
| `js/storage.js` | Saved progress, with repair of damaged data |
| `js/main.js` | Game flow and input |

`vendor/three.global.min.js` is Three.js 0.180.0 (MIT) bundled as a plain script, so the game also runs from `file://`. Fonts are Lilita One and Nunito (SIL OFL).

## Tests

```
node --test tests/sim.test.js   # rules; an autopilot proves every mode is beatable
node tests/e2e.js               # the real page in Chromium, needs playwright
```
