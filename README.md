# Pong - Retro Arcade Edition

A modern retro take on **Pong**, built with **Phaser 4**, **TypeScript** and **Vite**.

The game keeps the classic arcade feel with a CRT-inspired presentation, neon glow,
procedural particle trails, background music, sound effects, persistent audio
settings, local two-player matches, hidden paddle abilities and full touch support
on phones and tablets.

## Demo

```text
https://pong-4lf.pages.dev/
```

## Features

- **1 Player vs CPU** with four difficulty levels: `NOOB`, `MEDIUM`, `HARD` and `INFERNO`.
- **2 Players local** on the same keyboard or with touch controls.
- **Match types**: `CLASSIC` (60-second timer and sudden death on a tie),
  `BEST OF 3` (first player to reach 3 points) and `TENNIS`
  (first to 6 points with advantage; win by 2; deuce / advantage scoring).
- **Simultaneous paddle selection** for local matches. Both players must choose
  different styles.
- **14 paddle styles**, each with its own abilities; see [Paddle abilities](#paddle-abilities).
- **World of Ice**: six crystals for cyan (10 px collision radius; 20 px diameter),
  four for white. If an ice owner hits a crystal, all crystals shatter, the
  opponent is frozen for 1 s and crystals respawn after 2 s. If the rival hits a
  crystal, only that crystal breaks; missing crystals can be restored on rival
  hits past halfway. Frozen paddles cannot move vertically, but their abilities
  are not cancelled.
- **Retro CRT-style background**, scanlines, neon paddles and ball trail.
- **Keyboard-only navigation** across all menus and the pause menu.
- **Touch navigation D-pad** and in-game touch buttons for mobile devices and tablets.
- **Portrait orientation lock** with a full-screen "Gira tu dispositivo" overlay.
- **Settings screen** for music and SFX volume, persisted in `localStorage`.
- GitHub Pages deployment with automatic builds from GitHub Actions.

## Paddle abilities

All **14** paddle styles add abilities. `WHITE`, `EMERALD`, `CYAN`, `YELLOW`,
`PINK`, `VIOLET`, `ORANGE`, `RED`, `BRONZE`, `BLACK`, `SILVER`, `GOLD`,
`FOREST`, `COBALT`. 1P keyboard shortcuts are listed under
[Controls](#controls); 2P uses the paddle selection shown in
[Paddle selection](#paddle-selection).

### WHITE (`white`)

- Base retro paddle plus hidden random mode: local 2P when white is present,
  1P with `R`. Invisible; paddle color/aura unchanged.
- **Random pool:** only **Tezuka Zone** and **World of Ice**, for serve and
  rally; no consecutive repeat; rally draws use a shuffled bag. No random
  Tannhäuser, Spin Serve, Moon Volley or Tezuka Phantom.
- **Tezuka Zone** waits for the white paddle's first hit in the current point if
  drawn earlier; random white disables Phantom transitions. **World of Ice** has
  no activation condition; four crystals for white, six for cyan. If it ends
  without cyan, all crystals shatter without respawn; if cyan is present, its
  ice remains. Missing crystals can be restored on rival hits past halfway.
- **Rai (separate):** double-tap up/down within 400 ms to vertical-mirror
  teleport; arm **Rai Shot** nominal `+300 %` `hitSpeed` (total `4×`, actual
  realized scalar speed follows `RaiController`) + electric zigzag; max **4 uses
  per match**; cancelled if opponent hits first; opponent return `/1.5`. Rai use
  suppresses current random ability until a later draw; draws can reappear on
  later rolls in same point. `R` toggles random mode, not Rai.
- Freezing an opponent never cancels abilities.

### EMERALD (`green`)

- **Tezuka Zone / Tezuka Phantom:** curved ball toward paddle / flatter wall
  rebound. Phantom reduces the vertical rebound component to `30 %`, recomputes
  horizontal velocity to preserve scalar speed and does not accelerate; Zone
  alternates with Phantom on eligible wall rebounds after a hit. Corner hits
  lose the current hit.
- White hidden abilities never disable green Tezuka. 1P shortcut `N`.

### CYAN (`cyan`)

- **Tannhäuser Serve:** on Cyan's serve hit, while ice is enabled, suppress
  top/bottom wall rebounds until the next paddle hit; horizontal velocity
  continues. It does **not** apply `+15 %` or any other wall-speed boost; the
  source `applyTannhauserWallBoost` is unreachable. No glowing rail or extra
  serve-speed boost. Cyan must serve; it cannot trigger mid-rally.
- **World of Ice:** six crystals. **Cyan/ice-owner** hitting one shatters all +
  freezes opponent 1 s + respawn after 2 s; **rival** hitting one removes only
  that crystal, no freeze, no immediate respawn. Missing crystals restored on
  qualifying rival hits past halfway. Remains active if white temporarily owns
  ice. 1P shortcut `K`.

### BLACK (`black`)

- **Fu:** `+30 %` serve speed.
- **Ka:** `+20 %` non-serve shot speed; opponent's total shot/paddle-speed
  multiplier `×0.85` for 3 s. This does not independently reduce every constant
  inside other abilities.
- **Rai:** double-tap up/down within 400 ms; vertical-mirror teleport + **Rai
  Shot** nominal `+300 %` `hitSpeed` (total `4×`, actual realized scalar speed
  follows `RaiController`) + electric zigzag; max **14 uses per match**; cancelled
  if opponent hits first; opponent return `/1.5` (`return speed reduction
  0.50`); no time expiration. 1P shortcut `G`; mobile double-tap same up/down on
  black-paddle side. **Source issue:** current `getCurrentCpuPaddle()` doesn't
  report Black, so `G` reselects rather than toggles it off in 1P.

### BRONZE (`brown`)

- **Disappearing Serve:** hide ball + ball trail + base Spin Serve for `0.5 s`
  after serve hit once ball crosses center; physics/scoring continue. Reveal
  earlier on first paddle hit.
- **Tsubame Gaeshi:** after crossing halfway, qualifying top/bottom wall removes
  vertical velocity; `+20 %` on horizontal `vx`; `vy=0`; horizontal toward
  rival; no normal wall rebound; no Bronze effect already active. It does not
  add `+20 %` total speed.
- **Hakugei:** normal travel → curve after center → opposite wall → angled return;
  cannot start during another Bronze effect. 1P shortcut `C`.
- **Higuma Otoshi:** on rally hit while no Bronze effect and ball already has
  imprinted effect, incoming scalar speed `×2` capped at `maxSpeed`; cancels
  the imprinted ball effect. No serve version.

### YELLOW (`yellow`)

- **Moon Volley:** every real hit + serve; `44.7°–54.4°` arc toward return;
  ends on wall, paddle or `1.8 s`; clone excluded.
- **Spin Serve:** visible spin + thin trail; on yellow serve, high arc armed;
  spin curve activates after first wall; `SPIN_CURVE_MAX=0.45`, `rate=1.6`,
  `max=3 s`; ends on **any paddle hit**, total curvature, timeout or point
  end/reset. **Synchro:** clone for whole match near midfield opposite vertical
  side (`P1 X=300`, `P2 X=500`, Y=midfield); `resetRound` recenters per point;
  inverted vertical; returns toward rival; no serves; no Moon Volley/Spin;
  only this clone. 1P shortcut `O`.

### VIOLET (`purple`)

- **Habu:** non-serve paddle hit with `abs(relativeImpact) < 0.8` (no separate
  horizontal-corner test); cross halfway; serpentine sweep; `+8 %`
  `forwardSpeed` capped `500`; max velocity `1600`; `sweepSpeed=780`. Actual
  output scalar speed varies. **Shukuchiho:** after opponent return, holding one
  vertical direction `+30 %` paddle; releasing doesn't cancel; changing
  direction cancels. **Big Bang:** purple serve; top/bottom wall `+30 %` while
  active; rival return `-20 %` with floor `300`. 1P shortcut `H`.

### ORANGE (`orange`)

- **Hadoukyū:** serve + rally; random `±10°` angle; outgoing speed gain
  `centerFactor × 108 %`, max at paddle center, none at vertical edge; base is
  `currentBallSpeed`; `centerFactor=1-abs(relativeImpact)`; opponent paddle
  `0.75×` while Hadoukyū shot active; opponent return
  `max(BALL_BASE_SPEED × 0.6, launchedSpeed × 0.5)`; no stacking; hitting again
  rearms. 1P shortcut `I`; label `ORANGE`.

### RED (`red`)

- **Split Step:** permanent `+10 %` paddle speed.
- **Knuckle Serve:** Red serve arms; first qualifying past-center top/bottom
  wall `+30 %`, capped at `maxSpeed`, aimed at rival paddle's current X/Y;
  early walls don't trigger; shot ends. Source comment `+20 %` in `BallPhysics`
  is stale.
- **Bloodshot:** direct hits + qualifying Red serve returns after wall add
  temporary stacks (max 3); opponent paddle + output speed `× max(0.4,
  1 - temporaryStacks × 1/30)`. Wall resets temporary. If temporary is at 3,
  another qualifying hit converts to one permanent stack (max 3); opponent
  `× max(0.4, 1 - permanentStacks × 0.10)`. Factors multiply; `0.4` is a
  per-factor floor, not necessarily combined `0.4`. Temporary + permanent
  persist per match, not per point. `BLOODSHOT_STUN_MS` exists but `isStunned()`
  returns `false`.
- **Phantom Ball:** non-Knuckle / non-serve past halfway; disabled while
  `knuckleServeShot`, `knuckleActive`, `serveInFlight`, or Phantom already
  active; strict past-center; one per shot; `800 ms`; hide/reappear opposite
  top/bottom wall; preserve saved velocity; shatter + reappear; no overlap.
  1P shortcut `B`.

### PINK (`pink`)

- **Wonder Castle:** `+30 %` paddle speed when `wonderCastleActive`; rejected
  when `opponentWallBounce`; pink hits reset it; non-pink walls set it.
- **Tightrope Walking:** pink arms; top/bottom rebound in central 135 px zone;
  attach center; vertical walk `900 ms` or opposite wall; arc return `+50 %`;
  rearm on pink.
- **Temporal Difference Hell:** pink last hit; top/bottom rebounds; no Tightrope;
  progressive arc `+30 %`. Cancellation follows `PinkTrajectory` / `BallPhysics`.
  1P shortcut `M`. Nothing here is pending specification.

### SILVER (`gray`)

- **Eighth Consciousness:** 4 ghost balls per silver hit; max 5 incl. real;
  `1200 ms`, `400 ms` fade; clear on any real paddle hit; no recursive spawning;
  permanent `+20 %` paddle speed. 1P shortcut `J`.

### GOLD (`gold`)

- **Star Bible:** `+30 %` paddle + `+30 %` shot speed on **every Gold hit,
  serve + rally**; Entaku is separate, not excluded. Source comments saying
  “normal only / Entaku excluded” are stale.
- **Entaku Shot:** rally hit (not serve); top/bottom wall after earlier halfway;
  `forwardSpeed +500 %`, capped `960`; `maxVelocity=1600` (per axis); P1 X
  `300`; P2 X `500`; `loopRadius=62`, `strength=1.5`. `+500 %` applies to
  `forwardSpeed`, **not unconditional total output speed**; actual scalar output
  varies. Star Bible `+30 %` is separate. 1P shortcut `U`.

### FOREST (`dark_green`)

- **Teni Muhō No Kiwami:** `+20 %` paddle + `+30 %` shot speed.
- **Clone Technique:** clone on opponent hit (serve included); random owner's
  side; hit clone removes itself; original Forest hit clears **all** clones;
  `6 s` + opponent-hit spawns share max **4 active clones**; original not counted
  in cap; per-point reset. No clone serve interception. `CLONE_MARGIN_Y=70`;
  `CLONE_CENTER_MARGIN=70`; source does **not** prove original paddle, ball or
  final openings are left clear. 1P shortcut `T`.

### COBALT (`blue`)

- **Semigod:** `+20 %` paddle + `+30 %` shot speed.
- **Yips:** `700 ms` eye blink on blue hit; `blinking` prevents retrigger while
  animation runs; time threshold `0 s`; audio suppression at 20 s stops music +
  blocks **future** SFX (doesn't cancel SFX already playing); restoring audio
  output doesn't itself restart music; saved settings unchanged. Opponent
  controls invert at 40 s in local when Cobalt is on the rival's side; **current
  CPU/1P code doesn't invert P1 because no CPU opponent shares the inversion**.
  1P shortcut `Y`.

## Controls

| Action | Keys |
| --- | --- |
| Navigate menus | `Up` / `Down` or `W` / `S` |
| Adjust audio volume | `Left` / `Right` or `A` / `D` |
| Confirm | `Enter` or `Space` |
| Back | `Esc` |
| P1 paddle selection | `W` / `S` up/down; `A` / `D` left/right; `Space` toggles ready; locked while ready |
| P2 paddle selection | `Up` / `Down`; `Left` / `Right`; `Enter` toggles ready; locked while ready |
| Player 1 (1P mode) | `Up` / `Down` or `W` / `S` |
| Player 1 (2P mode) | `W` / `S` |
| Player 2 (2P mode) | `Up` / `Down` |
| Pause / resume | `P` or `Esc` |
| Pause menu navigation | `Up` / `Down` or `W` / `S` |
| Pause menu confirm | `Enter` or `Space` |
| Fullscreen | `F` |
| Paddle ability shortcuts (1P) | See table below |
| Rai teleport (1P/2P) | Double-tap `W`/`S` or `↑`/`↓` within 400 ms — black paddle: max 14 uses; white paddle: max 4 uses (mobile: double-tap the same ↑/↓ touch button) |

**1 Player paddle shortcuts.** These are registered only in CPU / 1 Player mode;
all paddle-selection shortcuts clear previously selected P1 abilities first and
are mutually exclusive. Shortcuts not listed here do not select paddles.

| Key | Paddle | Key | Paddle |
| --- | --- | --- | --- |
| `N` | EMERALD (`green`) | `K` | CYAN (`cyan`) |
| `O` | YELLOW (`yellow`) | `R` | WHITE (`white`, random hidden abilities) |
| `M` | PINK (`pink`) | `H` | VIOLET (`purple`) |
| `I` | ORANGE (`orange`) | `B` | RED (`red`) |
| `C` | BRONZE (`brown`) | `J` | SILVER (`gray`) |
| `U` | GOLD (`gold`) | `G` | BLACK (`black`) |
| `T` | FOREST (`dark_green`) | `Y` | COBALT (`blue`) |

### Touch controls

On phones and tablets the game shows:

- A **navigation D-pad** with `OK` and `BACK` buttons for menus, pause and game over.
- In **2 Players**, P1 up/down + P2 up/down buttons during gameplay.
- In **1 Player**, P1 up/down + a right-side paddle selector (up/down cycle paddle;
  `NULL`, white, and the other paddles are listed by `CPU_PADDLE_CHOICES`);
  the right side is not P2 paddle control. All in-game arrows are rendered at
  **3/4** scale in both modes; there is no 1P-only smaller/larger right-side override.
- A floating **pause button** and a **fullscreen button**.
- A full-screen orientation overlay while the device is in portrait.
- **Rai teleport**: double-tap the same ↑ or ↓ touch button (within 400 ms) on
  the side using the black or white paddle.

Desktop browsers never show the touch overlay. For development and testing, touch
mode can be forced with `?touch` or `#touch` in the URL.

## Menus

### Main menu

- **1 PLAYER**: opens the match-type selector, then the difficulty selector.
- **2 PLAYERS**: opens the match-type selector, then the simultaneous paddle selector.
- **SETTINGS**: opens the audio settings screen.
- **CREDITS**: shows the project credits and version.

### Difficulty selector

Choose between `NOOB`, `MEDIUM`, `HARD` and `INFERNO`, or go back to the main menu.
`medium` is the default. These settings only change CPU AI; they do not change
scoring, match type, human paddle speed, ball speed or match duration.

| Difficulty | `reactionMs` | `errorPx` | `maxSpeed` (CPU px/s) | `predicts` |
| --- | ---: | ---: | ---: | --- |
| `noob` / `NOOB` | 300 | 90 | 170 | `false` |
| `medium` / `MEDIUM` | 220 | 70 | 230 | `true` |
| `hard` / `HARD` | 140 | 40 | 270 | `true` |
| `inferno` / `INFERNO` | 40 | 10 | 310 | `true` |

When `predicts` is false, the CPU aims at current ball `y` plus random error;
when true, it predicts wall-folded impact if the ball is moving toward it and
otherwise returns toward center. `maxSpeed` can be reduced by active
slowdowns. `speedFactor` is optional in code but no current difficulty sets it.

### Match type selector

- **CLASSIC (1 MIN)**: 60-second timer; highest score wins, or sudden death if tied.
- **BEST OF 3**: first player to reach 3 points takes the match. The menu label
  says `BEST OF 3`, but the implemented condition checks total points reached,
  not a best-of-three match requiring two wins.
- **TENNIS (FIRST TO 6)**: first player to reach 6 points with a lead of 2.
  Deuce / advantage rules apply once both players have reached 5; scoring shown
  in game is numeric, not `15 / 30 / 40`. The in-game hints in
  `NavigationController` are stale; `MatchController` contains the actual rules.

### Paddle selection

Both players confirm independently. Internal styles and display labels are:

| Internal style | Menu label | Internal style | Menu label |
| --- | --- | --- | --- |
| `white` | `WHITE` | `brown` | `BRONZE` |
| `yellow` | `YELLOW` | `gray` | `SILVER` |
| `cyan` | `CYAN` | `pink` | `PINK` |
| `green` | `EMERALD` | `red` | `RED` |
| `black` | `BLACK` | `purple` | `VIOLET` |
| `gold` | `GOLD` | `orange` | `ORANGE` |
| `dark_green` | `FOREST` | `blue` | `COBALT` |

Selecting the same style as the opponent cannot be confirmed while the opponent
is ready; rejection plays a sound and shakes the camera until one player changes.
A player cannot navigate while ready; `Space` (P1) / `Enter` (P2) or `BACK`
unconfirms. If both players tried to start on the same style, P2 confirmation is
reset. `BACK` first resets confirmations without changing styles, then returns to
match type.

**1 Player paddle choice:** keyboard shortcuts listed under
[Paddle ability shortcuts (1P)](#controls) toggle P1 paddles; pressing the key
for active paddle reverts to plain `NULL` / white. On mobile, right-side up/down
in 1 Player cycles `CPU_PADDLE_CHOICES`, using `CPU_PADDLE_LABELS`. `NULL` means
plain white with hidden random abilities off; `WHITE` means white + random hidden
abilities. The separate 2P display labels above (`EMERALD`, `BRONZE`, etc.) are
not identical to mobile 1P labels (`GREEN`, `BROWN`, etc.). The right zone shows
the selected paddle. `BLACK`, `GOLD`, etc. refer to `PaddleSkin` ids above.

### Settings

- **MUSIC VOLUME**: `0%` to `100%`, adjusted in steps of `10`.
- **SFX VOLUME**: `0%` to `100%`, adjusted in steps of `10`.
- **BACK**: returns to the main menu.

Changes are saved automatically. Music volume updates currently playing music;
SFX volume applies to subsequently triggered sound effects.

### Pause menu

- `Up` / `Down` or `W` / `S`: select an option.
- `Enter` or `Space`: confirm.
- `Esc` or `P`: resume the match.

Available options: **CONTINUE**, **RESTART** and **MAIN MENU**.

## HUD

The in-game HUD only shows score, match timer and match status. `CLASSIC`
counts down from `1:00`; `BEST OF 3` / `TENNIS` count elapsed time up, with no
timeout. It never displays which hidden ability is active and never announces
frozen paddles. The ice block drawn over a paddle is the only freeze indicator.
Scores are raw totals; `BEST OF 3` shows `FIRST TO 3`, `TENNIS` shows
`DEUCE` / `ADVANTAGE` / `SET POINT`, classic sudden death shows
`SUDDEN DEATH`.

## Audio

Music is stored as MP3 and sound effects as WAV:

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

The total audio size is approximately **11.41 MiB** (`11,961,492` bytes; about
**11.96 MB** in decimal units).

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

Defaults: music `70%`, SFX `80%`. Persisted percentages are scaled by
`MUSIC_MAX_VOLUME=0.5` and `SFX_MAX_VOLUME=0.8` before reaching Phaser.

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
| TypeScript | ~5.7.x (lockfile currently resolves 5.7.3) |
| Vite | 6.x (lockfile currently resolves 6.4.5; package requests `^6.3.1`) |
| pnpm | 10.31.0 (`packageManager`) |
| Node.js | No `engines` restriction in `package.json`; GitHub Actions uses **Node 20** |

## Requirements

- [Node.js](https://nodejs.org); GitHub Actions builds with Node 20. No minimum
  Node version is declared in `package.json`.
- [pnpm](https://pnpm.io) 10 (`packageManager` pins `pnpm@10.31.0`).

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

```text
https://dherrera-software.github.io/Pong/
```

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

```text
https://dherrera-software.github.io/Pong/
```

### Manual trigger

Run the GitHub Pages workflow manually with `workflow_dispatch`. The generated
files are placed in `dist/` and are uploaded by the workflow.

### Cloudflare Pages (alternative script in `package.json`)

```bash
pnpm install --frozen-lockfile
pnpm run build-nolog
pnpm run deploy:cf
```

`deploy:cf` runs `pnpm exec wrangler pages deploy dist --project-name pong-4lf`.
`deploy:worker` (not needed for Cloudflare Pages + `_headers`) runs
`pnpm exec wrangler deploy --config proxy/cloudflare-worker/wrangler.toml`.
Wrangler **`4.172.1` is pinned** in `package.json` + `pnpm-lock.yaml`;
provider-side Cloudflare project setup is not shown in this repository. Requires
Node `>=22.12.0` for Wrangler.

See [docs/deployment.md](docs/deployment.md) for the detailed guide.

## Security

The game is a static client with no backend, cookies or user-generated text. Hardening applied:

- Strict **Content-Security-Policy** (`index.html` meta) and a `public/_headers` file for hosting platforms that support real headers (Cloudflare Pages).
- **Self-hosted** `Press Start 2P` font: no third-party origins are contacted at runtime.
- No `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `eval` / dynamic scripts;
  DOM updates use `textContent`, `classList`, `setAttribute`, `hidden`, Phaser
  setters, etc.; no user-generated text is rendered.
- `localStorage` audio values are type-checked, rounded, clamped `0..100`;
  persisted invalid fields fall back or clamp on load; JSON parsing/reads/writes
  use `try/catch`. `saveAudioSettings()` relies on callers; `clampVolume(NaN)`
  returns `0`, `Infinity → 100`, `-Infinity → 0`; no inspected UI callsite
  produces `NaN`.
- Debug hooks are compiled only in development (`dist/` contains none) and no source maps are shipped.
- CI actions pinned by commit SHA; no external build telemetry in `vite/config.prod.mjs`.
  The local `phasermsg` plugin prints a Phaser contact message; app `console.*`
  output is not stripped from production.

Run `pnpm exec playwright test --config playwright.capture.config.ts` to verify the CSP regression. See [docs/security-audit.md](docs/security-audit.md) for the full pentesting report.

## Project structure

```text
Pong/
  public/
    assets/audio/music/       MP3 music
    assets/audio/sfx/         WAV sound effects
    assets/bg.png
    assets/logo.png
    styles/                   base, touch, responsive, navigation CSS
    style.css                 @import aggregator
    favicon.png
  src/
    main.ts                   Browser bootstrap
    vite-env.d.ts
    game/
      main.ts                 Phaser configuration
      types.ts
      particles.ts
      ai/PaddleAI.ts          CPU paddle AI
      audio/                  Sound + persisted settings
      config/                 abilities.ts + gameplay.ts
      effects/                Visual / ability effects
      logic/                  Match-independent rules and ability state
      scenes/
        Boot.ts Preloader.ts MainMenu.ts Game.ts GameOver.ts
        game/                 Input, physics, match, ability controllers
        mainMenu/             Menu view, paddle select, navigation
      ui/                     HUD, keyboard + touch controls
  tests/                      Playwright tests
  docs/                       Deployment, audits, notes
  .github/workflows/          GitHub Pages deployment
  index.html
  package.json
  pnpm-lock.yaml
  playwright.capture.config.ts
  vite/                       Development + production Vite config
  DEV_LOG.md                  Recent development notes
  DEV_LOG_ARCHIVE.md          Older development history
```

## Credits

- **Design, programming and art:** Diego Herrera
- **Built with:** Phaser 4, TypeScript and Vite
- **Font:** "Press Start 2P"; in-game credits say SIL OFL, but no separate
  font license file is included in this repository.
- **Version:** 1.0.0

## License

MIT. `package.json` declares MIT, but `LICENSE` names **Phaser Studio Inc**
(copyright 2025), while project credits name **Diego Herrera**; verify attribution
before reuse.
