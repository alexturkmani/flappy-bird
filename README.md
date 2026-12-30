# Feather & Rust

A one-button 3D flying game: lifelike birds, rusting pipes. It runs in any modern browser. There is no build step and nothing to install.

**Play:** open `index.html`, or serve the folder with any static host (GitHub Pages works as is).

## What is in it

- **Four modes:** Classic, Adventure (power-ups, moving pipes), Expert, Zen
- **Four worlds:** Meadow, Canyon, Snow peaks, Night city, plus Journey, which travels through them all
- **Three cameras:** angled, side, and chase from behind the bird
- **Nine birds** to unlock with coins, each with its own way of flying (see `flight` in `js/config.js`), five power-ups, four medals, twelve trophies
- Auto quality that times your device while loading, keeps adjusting, and rests the scene behind open windows
- Photographic rendering: path-traced landscapes, feathered birds, physically based steel and gold, real shadows, lens blur and glow
- A 16-bit console interface: solid windows, chunky buttons, pixel lettering and icons
- Natural sound for each world, a quiet piano, and console bleeps for menus, coins and scores, all synthesised; saved progress, pause with countdown, settings, keyboard, touch and gamepad

| Action | Input |
| --- | --- |
| Flap | Tap, click, Space, W, Up, gamepad A |
| Glide (owl), dive (falcon) | Hold the flap button |
| Pause | P or Esc |
| Camera / Restart / Sound | C / R / M |

## Code

| File | Role |
| --- | --- |
| `js/config.js` | All tuning: modes, worlds, birds, power-ups, trophies |
| `js/sim.js` | Game rules, fixed 120 Hz step, no rendering or DOM |
| `js/assets.js` | Loads the textures in `assets/` and decodes their high dynamic range |
| `js/world.js` | Panorama, ground, grass, trees, city; swapping one world for another |
| `js/bird.js` | The nine birds: species, plumage laid feather by feather, animation |
| `js/models.js` | Pipes, coins and power-ups |
| `js/post.js` | The camera: lens blur, glow, tone curve, film grain |
| `js/stage.js` | Puts it together: cameras, particles, quality levels |
| `js/ui.js` | Menus and HUD |
| `js/audio.js` | Ambience, music and sound synthesis |
| `js/storage.js` | Saved progress, with repair of damaged data |
| `js/main.js` | Game flow and input |

`vendor/three.global.min.js` is Three.js 0.180.0 (MIT) bundled as a plain script, so the game also runs from `file://`. Fonts are Press Start 2P and Jersey 15 (SIL OFL, licences in `fonts/`).

### Pictures

Everything in `assets/` was made for this game: modelled in code and path-traced in Blender Cycles, or computed directly. Each file is a script holding one JPEG, because browsers do not let a page opened from disk use ordinary images in WebGL. A world is downloaded when it is first needed, so starting the game fetches a little under half of the folder (about 6 of 13 MB).

### Graphics levels

`Auto` times a few frames while loading to choose a starting point, then steps down in small amounts if play drops below about 54 frames a second.

| Level | What it draws |
| --- | --- |
| High | Everything, up to 3.7 million pixels, 2048 px shadows |
| Medium | No lens blur, less grass, 1024 px shadows |
| Low | No camera effects or shadows, sparse grass |

## Android app

`android/` wraps the game for Google Play. It works offline, asks for no permissions, and copies the game in when it is built. Start with `store/GUIDE.md`; the listing text, pictures and privacy policy are beside it in `store/`.

## Tests

```
node --test tests/sim.test.js   # rules; an autopilot proves every mode is beatable
node tests/e2e.js               # the real page in Chromium, needs playwright
```
