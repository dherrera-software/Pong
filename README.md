# Pong - Retro Arcade Edition

A modern retro take on **Pong**, built with **Phaser 4**, **TypeScript** and **Vite**.

The game keeps the classic arcade feel with a CRT-inspired presentation, neon glow,
procedural particle trails, background music, sound effects, persistent audio
settings, local two-player matches, hidden paddle abilities and full touch support
on phones and tablets.

## Demo

```text
https://dherrera-software.github.io/Pong/
```

## Features

- **1 Player vs CPU** with four difficulty levels: `NOOB`, `MEDIUM`, `HARD` and `INFERNO`.
- **2 Players local** on the same keyboard or with touch controls.
- **Match types**: `CLASSIC` (60-second timer and sudden death), `BEST OF 3` and `TENNIS`
  (deuce / advantage scoring).
- **Simultaneous paddle selection** for local matches. Both players must choose
  different styles.
- **Paddle styles** with their own abilities:
  - **WHITE**: pure retro look; in 2P local it secretly activates random abilities
    and can use **Rai** (max 4 uses per match).
  - **BLACK**: Fu serve, Ka shot and Rai teleport (secret shortcut `G`).
  - **DARK GREEN**: Teni Muhō No Kiwami and Clone Technique (shortcut `T`).
  - **BLUE**: Semigod and Yips (shortcut `Y`).
  - **CYAN**: Tannhäuser Serve and World of Ice.
  - **YELLOW**: Moon Volley, Spin Serve and Synchro.
  - **PINK**: selectable in 2P and toggleable with `M` in 1P vs CPU. Abilities are pending specification.
  - **BROWN**: shortcut `C` (was `F`).
- **Secret white-paddle abilities**: Tannhäuser Serve, Tezuka Zone, Tezuka Phantom
  and World of Ice. They are never announced in the HUD and never change the
  paddle color or aura.
- **World of Ice**: six crystals (10 px collision radius; 20 px diameter) — four
  when the white paddle owns the ice. When the rival hits past halfway, missing
  crystals are added while existing crystals and minimum-distance rules are kept.
  When an ice owner hits one, all crystals shatter and respawn after two seconds.
  The rival's paddle is frozen visually and physically, but its abilities are not
  cancelled.
- **Tezuka Zone / Phantom**: the ball curves toward the paddle or glides along the wall
  depending on the activated effect.
- **Tannhäuser Serve**: the serve travels flat along a glowing rail and skips wall
  rebounds until the next paddle hit.
- **Retro CRT-style background**, scanlines, neon paddles and ball trail.
- **Keyboard-only navigation** across all menus and the pause menu.
- **Touch navigation D-pad** and in-game touch buttons for mobile devices and tablets.
- **Portrait orientation lock** with a full-screen "Gira tu dispositivo" overlay.
- **Settings screen** for music and SFX volume, persisted in `localStorage`.
- GitHub Pages deployment with automatic builds from GitHub Actions.

## Paddle abilities

### Green paddle

- **Tezuka Zone**: curves the ball toward the paddle after a wall rebound.
- **Tezuka Phantom**: reduces the vertical wall rebound and extends the ball path.
- Both keep working while the white paddle uses its hidden abilities; a white
  ability change never disables the green paddle's Tezuka effects.

### Cyan paddle

- **Tannhäuser Serve**: active only during the serve.
- **World of Ice**: always available. Breaking a crystal freezes the opponent.
  The cyan paddle keeps ownership of the ice even if the white paddle secretly
  activates World of Ice during the same point.

### Black paddle

- **Fu**: +30 % serve speed on serve.
- **Ka**: +20 % normal-hit speed and weakens opponent effects by 15 % for 3 s.
- **Rai**: double-tap up/down within 400 ms to teleport by vertical mirror with a
  lightning visual. After teleport, the next black hit is a **Rai Shot** (+300 %
  speed, strong electric zigzag trajectory). Cancelled if the opponent hits first.
  Max 14 uses per match. Shortcut `G`. On mobile, double-tap the same ↑ or ↓
  touch button of the black-paddle side.
- Return speed reduction stays at `0.50`.

### Dark green paddle

- **Teni Muhō No Kiwami**: +20 % paddle speed and +30 % shot speed (like Star
  Bible). Shortcut `T`.
- **Clone Technique**: when the opponent hits the ball, a clone spawns at random
  on the owner's side; clones disappear if they hit the ball or the original
  returns; clones also spawn over time, max 4 clones (5 including original),
  always leaving openings.

### Blue paddle

- **Semigod**: +20 % paddle speed and +30 % shot speed (like Star Bible).
- **Yips** (match time):
  - from **0 s**, each blue hit triggers a **700 ms** eye-blink screen animation;
  - after **20 s**, music/SFX mute temporarily (no saved-settings change);
  - after **40 s**, opponent controls invert. Shortcut `Y`.

### Yellow paddle

- **Moon Volley**: every hit from the real yellow paddle, serve included, leaves
  in a high arc (44.7°–54.4°) toward the side of the return, with a wide yellow
  trail. The arc bends back toward the center and ends on a wall bounce, a paddle
  hit or after 1.8 s. The Synchro clone never triggers or inherits it.
- **Spin Serve**: the yellow ball keeps a visible spin marker and thin yellow
  trail throughout the match (including the menu). On the yellow serve the high
  Moon Volley arc is used and the Spin Serve curve is armed; it activates after
  the first wall bounce. The curve physics end when the rival returns the ball
  or the point ends.
- **Synchro**: a yellow clone paddle appears at match start in front of the
  owner's paddle near midfield, on the opposite vertical side of the center
  relative to the owner's paddle. It moves in the opposite vertical direction,
  returns the ball toward the rival, does not intercept serves, and stays active
  for the whole match.
- In 1 Player vs CPU, secret shortcuts toggle P1 abilities: `N` Tezuka, `K` Ice,
  `O` Yellow, `R` White random, `M` Pink (mutually exclusive).

### White paddle (random hidden abilities)

In 2 Players local, the white paddle gets hidden random abilities automatically.
In 1 Player vs CPU, press **R** to toggle the same random mode for P1 (mutually
exclusive with N/K/O/M). The paddle keeps its original white color and aura: no
HUD label, no sound on change, no visual hint.

- **Serve (random)**: when the white paddle serves, it gets **Tannhäuser Serve**
  or **Spin Serve** (yellow serve: high Moon Volley arc + Spin Serve curve after
  the first wall bounce).
- **Rally bag (random, no consecutive repeat)**: Tezuka Zone, Tezuka Phantom,
  World of Ice and Moon Volley.
- **Tezuka Zone / Tezuka Phantom**: require the white paddle to have hit the ball
  at least once during the current point. If drawn earlier, the ability waits and
  activates on that first hit.
- **World of Ice**: no activation condition. When this hidden ability ends after
  the rival returns the ball, all crystals shatter without freezing anyone and
  without respawning; they appear again only if World of Ice is activated again.
  If a cyan paddle is present, its permanent ice stays active instead. The white
  paddle plays with **4 crystals** (the cyan paddle keeps 6).
- **Moon Volley**: while active, every real hit by the white paddle launches the
  high arc toward the return side.
- **Rai**: double-tap up/down within 400 ms teleports the white paddle by vertical
  mirror (lightning visual) and arms the next hit as a **Rai Shot** (+300 % speed,
  electric zigzag). **Max 4 uses per match**; each use **cancels the current
  random ability** (Tezuka / World of Ice) until the next draw, which can still
  arrive on later rolls of the same point.
- Freezing an opponent never cancels their active abilities.

## Controls

| Action | Keys |
| --- | --- |
| Navigate menus | `Up` / `Down` or `W` / `S` |
| Adjust audio volume | `Left` / `Right` or `A` / `D` |
| Confirm | `Enter` or `Space` |
| Back | `Esc` |
| P1 paddle selection | `W` / `S`; `D` or `Space` confirms; `A` unconfirms |
| P2 paddle selection | `Up` / `Down`; `Enter` or `Right` confirms; `Left` unconfirms |
| Player 1 (1P mode) | `Up` / `Down` or `W` / `S` |
| Player 1 (2P mode) | `W` / `S` |
| Player 2 (2P mode) | `Up` / `Down` |
| Pause / resume | `P` or `Esc` |
| Pause menu navigation | `Up` / `Down` or `W` / `S` |
| Pause menu confirm | `Enter` or `Space` |
| Fullscreen | `F` |
| Paddle ability shortcuts (1P) | `G` Black, `C` Brown, `T` Dark Green, `Y` Blue |
| Rai teleport (1P/2P) | Double-tap `W`/`S` or `↑`/`↓` within 400 ms — black paddle: max 14 uses; white paddle: max 4 uses (mobile: double-tap the same ↑/↓ touch button) |

### Touch controls

On phones and tablets the game shows:

- A **navigation D-pad** with `OK` and `BACK` buttons for menus, pause and game over.
- Dedicated **P1 / P2 up and down buttons** during gameplay.
- A floating **pause button** and a **fullscreen button**.
- A full-screen orientation overlay while the device is in portrait.
- **Rai teleport**: double-tap the same ↑ or ↓ touch button (within 400 ms) on the side using the black or white paddle.

Desktop browsers never show the touch overlay. For development and testing, touch
mode can be forced with `?touch` or `#touch` in the URL.

## Menus

### Main menu

- **1 PLAYER**: opens the difficulty selector.
- **2 PLAYERS**: opens the match-type selector, then the simultaneous paddle selector.
- **SETTINGS**: opens the audio settings screen.
- **CREDITS**: shows the project credits and version.

### Difficulty selector

Choose between `NOOB`, `MEDIUM`, `HARD` and `INFERNO`, or go back to the main menu.
Each difficulty changes the CPU reaction time, aiming error and maximum speed.

### Match type selector

- **CLASSIC**: 60-second timer. A tie triggers sudden death.
- **BEST OF 3**: first player to win three points takes the match.
- **TENNIS**: tennis scoring with deuce and advantage.

### Paddle selection

Both players confirm independently. The available styles are `WHITE`, `GREEN`,
`CYAN`, `YELLOW` and `PINK`. Selecting the same style as the opponent is rejected with a sound and a
visual shake until one of the players changes it.

### Settings

- **MUSIC VOLUME**: `0%` to `100%`, adjusted in steps of `10`.
- **SFX VOLUME**: `0%` to `100%`, adjusted in steps of `10`.
- **BACK**: returns to the main menu.

Changes are applied immediately and saved automatically.

### Pause menu

- `Up` / `Down` or `W` / `S`: select an option.
- `Enter` or `Space`: confirm.
- `Esc` or `P`: resume the match.

Available options: **CONTINUE**, **RESTART** and **MAIN MENU**.

## HUD

The in-game HUD only shows the score, the match timer and the match status. It
never displays which hidden ability is active, and it never announces frozen
paddles. The ice block drawn over a paddle is the only freeze indicator.

## Audio

Music is stored as MP3 and sound effects as WAV, kept in their original quality:

```text
public/assets/audio/
  music/
    menu_theme.mp3
    gameplay_theme.mp3
  sfx/
    button_click.wav
    button_hover.wav
    paddle_hit.wav
    score.wav
    wall_bounce.wav
    ice_crush.wav
```

The total audio size is approximately **11.41 MB**.

### Saved settings

Audio settings are stored in `localStorage` under the key:

```text
pong.audio-settings.v1
```

Stored as JSON:

```json
{
  "musicVolume": 70,
  "sfxVolume": 80
}
```

Defaults: music `70%`, SFX `80%`.

## Mobile devices

Phones and tablets are fully supported:

- Portrait orientation pauses the game and shows a full-screen rotation overlay.
- Landscape orientation restores the match and requests fullscreen.
- Menus use a transparent D-pad with `OK` and `BACK` buttons.
- Gameplay uses transparent neon up/down button pairs for each player.
- Touch input is handled with multitouch-safe listeners; empty screen areas do not
  capture touches.
- Scroll and layout offsets are reset when orientation changes.

## Tech stack

| Technology | Version |
| --- | --- |
| Phaser | 4.0.0 |
| TypeScript | 5.7.x |
| Vite | 6.x |
| pnpm | 10.31.0 |
| Node.js (build) | 22 |

## Requirements

- [Node.js](https://nodejs.org) 20 or newer.
- [pnpm](https://pnpm.io) 10.

## Local development

```bash
pnpm install
pnpm dev
```

Open the development server shown in the terminal.

### Available scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server. |
| `pnpm dev-nolog` | Alias of `pnpm dev` (kept for compatibility). |
| `pnpm build` | Create a production build in `dist/`. |
| `pnpm build-nolog` | Alias of `pnpm build` (kept for compatibility). |
| `pnpm deploy:cf` | Deploy `dist/` manually to Cloudflare Pages with Wrangler. |
| `npx tsc --noEmit` | Type-check the project. |
| `npx playwright test --config playwright.capture.config.ts` | Run the Playwright suite. |

## Production build

```bash
pnpm install --frozen-lockfile
pnpm run build-nolog
```

The generated files are placed in `dist/`.

## Deploy to GitHub Pages

The game is deployed as a static site on **GitHub Pages**:

``text
https://dherrera-software.github.io/Pong/
``

The Vite configuration uses `base: './'`, so the generated asset URLs work both at
the site root and inside a subdirectory.

### Automatic deployment (GitHub Actions)

The workflow [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) builds and deploys on every push to `main` (and can also be run manually with `workflow_dispatch`).

Build settings used by the workflow:

| Setting | Value |
| --- | --- |
| Package manager | pnpm (from `packageManager` in `package.json`) |
| Node version | 20 |
| Install | `pnpm install --frozen-lockfile` |
| Build | `pnpm build-nolog` |
| Output directory | `dist` |

### One-time GitHub setup

1. In GitHub, go to **Settings -> Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` (or run the workflow manually). The site will be published at:

``text
https://dherrera-software.github.io/Pong/
``

### Manual deployment (optional)

`ash
pnpm install --frozen-lockfile
pnpm run build-nolog
`

The generated files are placed in `dist/` and can be published by the GitHub Pages workflow.

See [docs/deployment.md](docs/deployment.md) for the detailed guide.

## Security

The game is a static client with no backend, cookies or user-generated text. Hardening applied:

- Strict **Content-Security-Policy** (`index.html` meta) and a `public/_headers` file for hosting platforms that support real headers (Cloudflare Pages).
- **Self-hosted** `Press Start 2P` font: no third-party origins are contacted at runtime.
- No `innerHTML`/`eval`/dynamic scripts; all DOM writes use `textContent` with constants.
- `localStorage` settings are type-checked, clamped and parsed inside `try/catch`.
- Debug hooks are compiled only in development (`dist/` contains none) and no source maps are shipped.
- CI actions pinned by commit SHA; build telemetry removed.

Run `pnpm exec playwright test --config playwright.capture.config.ts` to verify the CSP regression. See [docs/security-audit.md](docs/security-audit.md) for the full pentesting report.

## Project structure

```text
public/
  assets/
    audio/
      music/       Background music (MP3)
      sfx/         Sound effects (WAV)
    bg.png
    logo.png
  styles/
    base.css
    touch-orientation.css
    touch-game.css
    touch-nav.css
    responsive.css
  style.css        @import aggregator
  favicon.png
src/
  game/
    audio/
      settings.ts  Audio settings persistence
      sound.ts     Music and SFX manager
    config/
      abilities.ts Ability constants
      gameplay.ts  Game constants, colors and difficulty configuration
    effects/
      paddle-aura.ts
      ball-trail.ts
      tezuka-cyclone.ts
      world-of-ice.ts
      tannhauser-serve.ts
      spin-serve.ts
      synchro-clone.ts
    logic/
      court.ts
      ice-abilities.ts
      random-white-paddle.ts
      yellow-abilities.ts
      tezuka-zone.ts
    scenes/
      game/        Pause, input, abilities, ice, Tezuka, physics and match controllers
      mainMenu/    Menu view, decorations, paddle select and navigation controllers
      Boot.ts
      Preloader.ts
      MainMenu.ts
      Game.ts
      GameOver.ts
    ui/
      hud.ts
      neon.ts
      pause-menu.ts
      player-controls.ts
      touch-shared.ts
      touch-fullscreen.ts
      touch-orientation.ts
      touch-game.ts
      touch-navigation.ts
      touch-controls.ts  Public facade
    ai/
      PaddleAI.ts
    main.ts
    particles.ts
    types.ts
  main.ts
  vite-env.d.ts
tests/
  match-modes.spec.ts
  tezuka-zone.spec.ts
  capture-mobile-orientation.spec.ts
  desktop-no-touch-controls.spec.ts
playwright.capture.config.ts
DEV_LOG.md           Recent development notes
DEV_LOG_ARCHIVE.md   Older development history
```

Source, CSS and documentation files stay under 500 lines. `pnpm-lock.yaml` is a
generated pnpm artifact and is intentionally excluded from that rule.

## Credits

- **Design, programming and art:** Diego Herrera
- **Built with:** Phaser 4, TypeScript and Vite
- **Font:** "Press Start 2P" (SIL Open Font License)
- **Version:** 1.0.0

## License

MIT
