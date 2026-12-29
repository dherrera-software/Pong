> Historial anterior (hasta 2026-11-13): `DEV_LOG_ARCHIVE.md`

## Animación cósmica de `Big Bang` (paleta morada, Offline + Online) (2026-12-29)

- **Efecto visual (`src/game/effects/big-bang-visuals.ts`, `367` líneas, compatible headless vía `BlendModes`):**
  - Colores añadidos en `ABILITIES.PURPLE` (`src/game/config/abilities.ts`): `BIG_BANG_COLOR` (`0x9333ea`), `BIG_BANG_GLOW` (`0xc084fc`), `BIG_BANG_ACCENT` (`0xf472b6`) y `BIG_BANG_CORE` (`0xffffff`).
  - **Lanzamiento (`'launch'`):** cono direccional violeta/magenta, anillo expansivo, destello estelar de 8 puntas, chispas frontales y sacudida (`75 ms`, `0.0028`).
  - **Vuelo activo:** núcleo supernova pulsante con estrella giratoria de 4 puntas, estela de plasma cónica (`22` puntos) y brasas cósmicas; se sobrecarga en magenta/dorado (`0xfde68a`) tras el rebote en pared (`+30%` velocidad).
  - **Detonación en pared (`'wall'`):** explosión de supernova con múltiples anillos de choque concéntricos, destello estelar asimétrico de 10 puntas, `24` esquirlas cósmicas, sacudida (`120 ms`, `0.0045`) y flash violeta (`90 ms`).
  - **Devolución rival (`'impact'`):** onda de absorción violeta/lavanda (`-20%` velocidad), `14` chispas disipándose y sacudida (`95 ms`, `0.0035`), limpiando el aura mientras las partículas remanentes terminan de desvanecerse.
- **Integración y paridad Online:**
  - `src/game/scenes/game/purple-controller.ts` (`323` líneas) y `src/game/scenes/game/ball-physics.ts`: `playBigBangBurst()`, `isBigBangBoosted()`, actualización en `updateHabu()` antes de early returns y limpieza segura en fin de punto/escena.
  - `shared/online-protocol.ts` (`298` líneas), `server/validation.ts` (`270` líneas), `server/sim/snapshot-builder.ts` (`159` líneas) y `src/game/online/guest-fx.ts` (`492` líneas): flags opcionales `bigBangActive`/`bigBangBoosted` y evento `big_bang_burst` (`launch | wall | impact`).
- **Verificación:**
  - `tests/online-abilities.test.mjs` + `tests/online-room-manager.test.mjs`: **19/19 PASS** (nuevo test `Purple (Big Bang)` validando `launch`, `wall`, `impact`, flags y esquema) ✅.
  - `npx tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · todos los archivos `< 500` líneas ✅.
  - Capturas en vivo (`verify-bigbang.mjs`, `0` errores JS): lanzamiento, vuelo cósmico, detonación en pared y absorción al devolver ✅.
  - Worker desplegado en Cloudflare como versión **`9a07ff45-8388-4e14-b2db-22626321bbf8`** (`209.77 KiB` gzip, startup `18 ms`).

## Fix lag mutuo Online: ventana de gracia P2P, timestep fijo 60 Hz y menor latencia (2026-12-29)

- **Causas raíz:**
  1. **Fallback prematuro a Cloudflare `SRV` (`~220 ms` RTT para ambos):** cuando Host y Guest confirmaban paleta en `< 2 s` mientras WebRTC aún negociaba (`1.1–2.5 s` en Wi-Fi), `RoomManager.setPaddleReady()` arrancaba inmediatamente en `'server'`, dejando toda la partida con `~220 ms` de latencia.
  2. **Señales WebRTC tempranas descartadas y sin reintento:** `P2pTransport.handleSignal()` ignoraba `offer`/ICE recibidos antes de crear `RTCPeerConnection`, y `OnlineClient` no reintentaba tras un fallo transitorio.
  3. **Saltos de física en `P2pHostSim`:** `online-ticker.js` disparaba cada `16 ms` y `p2p-host-sim.ts` descartaba ticks con `rawDelta < 12`, provocando frenazos de `28–32 ms` seguidos de pasos dobles.
  4. **Cuantización de input y trabajo redundante en cliente:** `GuestInputController` limitaba envíos a `28 ms` (`35 Hz`), paleta rival con `tau = 32 ms` y `clear()`/`draw()` cada frame en efectos inactivos de `GuestFxPlayer`.
- **Correcciones aplicadas:**
  - `server/room-helpers.ts` (`128` líneas) y `server/room-manager.ts` (`491` líneas): `P2P_READY_GRACE_MS = 2200`, `rtcNegotiating`, `schedulePendingP2pStart()`, `resetRtcState()` y arranque inmediato en `'p2p'` apenas llegan ambos `rtc_ready: true` (mantiene arranque `0 ms` sin WebRTC).
  - `src/game/online/p2p-transport.ts` (`309` líneas) y `src/game/online/client.ts` (`496` líneas): segundo STUN (`stun1.l.google.com:19302`), cola `pendingSignals` hasta que exista `RTCPeerConnection` y `1` reintento automático tras `1.5 s` si cae WebRTC en lobby/game over.
  - `public/online-ticker.js` (`8 ms`), `src/game/online/p2p-host-sim.ts` (`208` líneas) y `server/room-sim-runner.ts` (`140` líneas): acumulador de paso fijo `1000 / 60 ms` (máx `3` catch-up steps).
  - `src/game/online/guest-input.ts` (`SEND_INTERVAL_MS = 16`), `src/game/online/guest-ball.ts` (`deltaMs / 35`), `src/game/scenes/OnlineGuestGame.ts` (`delta / 16` + badge ámbar/verde `SRV`/`P2P` más legible), `src/game/online/guest-fx.ts` (`synchroDirty`, `tezukaDirty`, `raiDirty`) y `server/sim/snapshot-builder.ts` (omite `tezuka`/`entaku`/`habu` nulos y `knuckleActive: false`).
- **Verificación:**
  - `tests/online-room-manager.test.mjs` + `tests/online-abilities.test.mjs`: **18/18 PASS** ✅.
  - `npx tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · los 12 archivos `< 500` líneas ✅.
  - Worker desplegado en Cloudflare como versión **`7f5be1ac-7c60-4a16-977e-b350c732d463`** (`207.20 KiB` gzip, startup `25 ms`).
  - Prueba *fast-ready* en vivo contra producción (`wss://pong-online-server.dherrera200106.workers.dev`): ambos confirmaron paleta a los `100 ms` (`35150`/`35192 ms`), WebRTC completó `1.1 s` después (`36245`/`36290 ms`), `match_start` salió con **`transport: 'p2p'`** para ambos (`36522`/`36602 ms`) y **`wsGameplayCount: 0`** ✅.

## Paridad exacta de `Habu` en Online mediante sincronización de curvas Bézier (`GuestHabuController`) (2026-12-28)

- **Causa raíz:** en online `Habu` muestrea `snap.ball.x/y` dentro de `OnlineGuestGame.update()`, perdiendo puntos entre frames o paquetes UDP, desalineando `ball`/`BallTrail`/`SpinServe` respecto al óvalo dorado y desincronizando los 3 destellos de esquina (`habu_flash` en canal fiable vs `habuActive` en UDP).
- **Solución:**
  - `src/game/scenes/game/purple-controller.ts` (`288` líneas): exportado `WhipSegment`, añadido `habuId` incremental y `getVisualState()` (`id`, `segIndex`, `segProgress`, `segments`).
  - `shared/online-protocol.ts` (`295` líneas), `server/validation.ts` (`267` líneas), `server/sim/snapshot-builder.ts` (`154` líneas): añadido `SnapshotHabuSegment` y campo opcional `habu` en `GameSnapshotPayload` (validación `1..4` segmentos, coords acotadas `-500..2000`, `durationMs` `1..5000`).
  - `src/game/online/guest-habu.ts` (nuevo, `144` líneas) y `src/game/online/guest-fx.ts` (`466` líneas): reconstruye la curva exacta de 3 tramos Bézier cúbicos con muestreo uniforme (`TRAIL_STEP = 0.028`), dispara los 3 destellos estelares exactamente en `p0` y los cruces de tramo `b = 1, 2`, y bloquea `ball.setPosition(head.x, head.y)` antes de `SpinServe` y `BallTrail`.
- **Verificación:**
  - `tests/online-abilities.test.mjs` + `tests/online-room-manager.test.mjs`: **18/18 PASS** ✅.
  - `npx tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · todos los archivos `< 500` líneas ✅.
  - Capturas en vivo 2 navegadores (`verify-habu-visual.mjs`, `habuSnaps: 106`, `habuFlashes: 5`, `habuClears: 9`, `badSnapshots: []`, `errors: []`): bucle amarillo fluido, óvalo dorado alineado con la bola y destellos exactos en los vértices, idénticos en P1 y P2 y limpieza total al finalizar ✅.
  - Worker desplegado en Cloudflare como versión **`cd13aa2c-e277-40f2-bf8e-30a5dc4633e6`** (`206.69 KiB` gzip).

## Paridad visual `Hadoukyū`/`Habu`/`Entaku`, controles táctiles por lado y pausa mutua (`CONTINUE` + `REMATCH`) (2026-12-28)

- **Paridad visual Online vs 1P/2P:**
  1. **`Hadoukyū` (naranja):** `HadoukyuAuraEffect.begin()` pintaba la bola con `0x80f4ff` mientras `ABILITIES.ORANGE.HADOUKYU_TINT` es `0x7dd3fc`, así que `snapshot-builder.ts` emitía siempre `hadoukyuActive: false` y apagaba el aura en el frame 1. Añadido `HadoukyuAuraEffect.isActive()` y usado directamente en `server/sim/snapshot-builder.ts`.
  2. **`Habu` (morada):** emitido `habu_clear` en `PurpleController.stopVisual()`, evitado el `hardSnap` por `vxMismatch` en bucles Ohabu y bajado `tau` de suavizado curvo a `8 ms` en `src/game/online/guest-ball.ts`; `GuestFxPlayer` ahora agrega los puntos exactos `(snap.ball.x, snap.ball.y)` una vez por `snap.seq`, preserva `habu_flash` previo y limpia la cinta al terminar `habuActive`.
  3. **`Entaku Shot` (dorada):** añadidos `originX`/`originY` y `getVisualState()` en `src/game/scenes/game/entaku-controller.ts`, campo opcional `entaku` en `GameSnapshotPayload` / `snapshotSchema` / `snapshot-builder.ts` y sincronización autoritativa en `GuestFxPlayer` (`charging` / `launched`, `chargeProgress`, `flightProgress` real) con eventos idempotentes.
  4. **`Knuckle Serve` (roja) y `Eighth Consciousness` (gris):** añadido flag opcional `knuckleActive` para mostrar halo/puntos rojos (`0xff3333`) en `SpinServeEffect` online; `eighth_spawn` ahora genera las bolas fantasma desde `(ev.x, ev.y)` exactos en lugar de la pelota interpolada.
- **Controles táctiles móviles en el lado de cada jugador:**
  - `src/game/ui/touch-shared.ts` y `src/game/ui/touch-game.ts`: añadido `LeftTouchZoneMode` (`'player1' | 'hidden'`) y `syncLeftTouchZoneMode()`.
  - `src/game/scenes/OnlineGuestGame.ts`: P1 (Host / izquierda) muestra solo `touch-zone-left`, P2 (Guest / derecha) muestra solo `touch-zone-right`, filtra `onTouchInput`/`onRaiTap` por `localPlayer` e invierte la zona correcta con `setTouchZoneInverted(this.localPlayer, this.invertVisual)` en `Yips`.
- **Menú de pausa Online con `REMATCH` y confirmación mutua para `CONTINUE` y `REMATCH` (`ONLINE_PROTOCOL_VERSION = 4` / `global-lobby-sam-v4`):**
  - `shared/online-protocol.ts`, `server/validation.ts`, `server/room-helpers.ts`, `server/room-pause.ts` (nuevo, `80` líneas), `server/room-manager.ts`, `server/index.ts`, `server/cf-worker/worker.ts`: `PauseStatePayload` con `resumeP1/P2` y `rematchP1/P2`, nuevo mensaje `p2p_rematch`, `handlePauseToggle` y `handleRematchVote` en partida pausada exigen acuerdo mutuo de Host y Guest antes de reanudar o reiniciar.
  - `src/game/online/p2p-transport.ts`, `src/game/online/p2p-host-sim.ts`, `src/game/online/client.ts`: misma máquina de estado de consentimiento mutuo en modo WebRTC P2P (`pause_rematch` → `p2p_rematch`).
  - `src/game/ui/pause-menu.ts`: 3 botones visibles en online (`CONTINUE`, `REMATCH`, `LEAVE ROOM`) + `setStatus()` para avisos de espera/solicitud del rival.
  - `src/game/online/guest-pause-status.ts` (nuevo, `66` líneas) y `src/game/scenes/OnlineGuestGame.ts` (`487` líneas): conserva el cursor del menú cuando llega el voto del rival y reinicia limpiamente en `match_start` tras `REMATCH` mutuo.
- **Verificación:**
  - `tests/online-abilities.test.mjs` + `tests/online-room-manager.test.mjs`: **18/18 PASS** ✅.
  - `npx tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · los 21 archivos tocados/creados `< 500` líneas ✅.
  - E2E real 2 navegadores móviles (`?touch=1`, P2P directo): `Host { left: true, right: false }`, `Guest { left: false, right: true }`, pausa con `CONTINUE` mutuo (`WAITING FOR RIVAL TO RESUME...` / `RIVAL WANTS TO RESUME!`), `REMATCH` mutuo desde pausa (`WAITING FOR RIVAL FOR REMATCH...` / `RIVAL WANTS A REMATCH!`), controles reasignados correctamente tras reiniciar, `0` errores ✅.
  - Worker desplegado en Cloudflare como versión **`11c7298e-aa86-4d9d-a6eb-2dff81e7d1e8`** (`206.30 KiB` gzip).

## Paridad visual y lógica de las 14 habilidades en Online + Suite `online-abilities.test.mjs` (2026-12-28)

- **Bugs críticos y de paridad corregidos (detectados por auditoría y tests):**
  1. **`BlueController` (`Yips`) crash en servidor al segundo `40`:** llamaba `setTouchZoneInverted()` (DOM) dentro de `ServerMatchSim` (`ReferenceError: document is not defined`) y `setAudioSuppressed()` global; ahora ambos se omiten cuando `s.mode === 'online'` y `snapshot-builder.ts` expone `audioSuppressed: s.blue.isSilenceActive()`.
  2. **`ServerMatchSim.queueSfx` descartaba el `100%` de los SFX:** añadía `key` a `sfxSeenThisTick` antes de llamar `emitOnlineFx()`, que volvía a comprobar `sfxSeenThisTick` y retornaba temprano; eliminado el doble chequeo.
  3. **`HeadlessPhysicsWorld` ignoraba `processCallback` (4º argumento de `collider`):** hacía que el clon `Synchro` (amarilla) bloqueara los propios tiros y saques; añadido soporte en `headless-objects.ts` y `server-match-sim.ts`.
  4. **Tezuka Zone (verde):** añadidos `tezuka: { player, proximity }` en `GameSnapshotPayload`, `tezuka_pulse` en `TezukaController`, render del `TezukaCycloneEffect` en `GuestFxPlayer` y fix de `faceX` para P2 en `tezuka-cyclone.ts`.
  5. **Zero Shiki (verde esmeralda):** emitidos `zero_shiki_start` y `zero_shiki_clear` en `zero-shiki.ts` y creado `src/game/online/guest-zero-shiki.ts` (`144` líneas) con polvo, marca de derrape y aura esmeralda.
  6. **Entaku Shot (dorada):** `entaku_launch` incluye `vx`/`vy`, añadido `entaku_clear` en `stopVisual()` y corregidos contadores de carga (`0–220 ms`) y vuelo (`0–450 ms`) en `GuestFxPlayer`.
  7. **Eighth Consciousness (gris):** PRNG determinista `mulberry32(seed)` en `eighth-consciousness.ts`, `seed` incluido en `eighth_spawn` (capturando `vx/vy` previo al desvío) y emisión de `eighth_clear` al limpiar fantasmas activos.
  8. **Rai Shot / Hadoukyū / Habu / Clones / World of Ice blanca:** rayos de `rai_shot` en `GuestFxPlayer`; suavizado de `raiActive` en `guest-ball.ts`; resincronización automática de `hadoukyu_start`/`end` ante pérdida UDP; destellos de esquina de `Habu` ya no se cortan al terminar el látigo; `sparks`/`sfx` emitidos en `handleDarkGreenCloneHit`, `handleSynchroHit` (sin duplicar `shake`) y `destroyCloneOnHit`; `ice_shatter` en `deactivateWhiteIce`; `habu_clear` y `hadoukyu_end` al puntuar/iniciar cuenta atrás.
- **Verificación:**
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅.
  - **`tests/online-abilities.test.mjs` (12 tests, 14 paletas) + `tests/online-room-manager.test.mjs` (6 tests):** **18/18 PASS** ✅.
  - Playwright offline (`match-modes`, `security-csp`): **2/2 PASS** ✅.
  - E2E real 2 navegadores (`verify-online-p2p.mts`): P2P + Revancha (`4/4 p2p`, `wsGameplayCount: 0`, `srvSnaps: 0/0`) y Fallback (`server`, `177/177` snaps), `0` errores JS/WS/CSP ✅.
  - Worker desplegado en Cloudflare como versión **`99b4a226-14c3-4bb9-b82f-58114e402e14`** (`205.46 KiB` gzip).

## Opción 3 — Híbrido WebRTC P2P directo + Fallback automático a servidor + Fix `ServerMatchSim` (2026-12-28)

- **Bugs reales de `ServerMatchSim` corregidos (auditoría completa de `GameScene`):**
  - Faltaban 7 miembros usados por controladores (`speedLevel`, `lastTimerLabel`, `pinkIronPoleStrikeActive`, `pinkTemporalDifferenceHellActive` y los 6 getters/setters de habilidades rosas); añadido en `server/sim/server-match-sim.ts` (`456` líneas) tras extraer `updateSymmetricPaddles` a `server/sim/sim-paddles.ts` (`82` líneas).
  - `src/game/online/guest-ball.ts`: corregido falso `hardSnap` (`vxFlipped` ahora compara contra la velocidad predicha actual `this.vx` en lugar de `lastVxSign` obsoleto).
- **Señalización WebRTC P2P y Fallback (`ONLINE_PROTOCOL_VERSION = 3`):**
  - `shared/online-protocol.ts`, `server/validation.ts`, `server/room-helpers.ts`, `server/room-manager.ts` (`464` líneas), `server/index.ts`, `server/cf-worker/worker.ts` (`global-lobby-sam-v3`, desplegado como versión **`d7e91f94-8d47-4bab-96f7-834883019b36`**, `204.74 KiB` gzip):
    - Nuevos mensajes `rtc_signal` (offer/answer/ICE en bucket stream), `rtc_ready` y `p2p_game_over` (solo aceptado del Host cuando `transport === 'p2p'`; `game_over` clásico sigue bloqueado).
    - `startMatch()` elige `transport: 'p2p'` si ambos pares completan WebRTC (sin arrancar `ServerMatchSim` en Cloudflare) o cae automáticamente a `transport: 'server'`.
- **Transporte P2P cliente (`src/game/online/` + `OnlineGuestGame.ts`):**
  - `src/game/online/p2p-transport.ts` (`296` líneas): doble `RTCDataChannel` (`pong-state` UDP no ordenado `maxRetransmits: 0` para `60 Hz` e inputs; `pong-events` ordenado para FX/pausa/RTT), cola de ICE candidatos y degradación limpia si falta `RTCPeerConnection` o falla ICE.
  - `src/game/online/p2p-host-sim.ts` (`150` líneas): ejecuta `ServerMatchSim` en el navegador del Host usando `public/online-ticker.js` (`16 ms`, inmune a pestañas en segundo plano).
  - `src/game/online/client.ts` (`477` líneas): negocia P2P al entrar en `paddle_select` y lo mantiene vivo durante revanchas (`game_over → rematch`), enrutando inputs/pausa por P2P o WS según `activeTransport`.
  - `src/game/scenes/OnlineGuestGame.ts` (`499` líneas): descarta snapshots UDP fuera de orden (`seq <= lastSnapSeq`) y añade badge discreto (`P2P HOST` / `P2P XXms` / `SRV XXms`).
- **Verificación:**
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅.
  - `tests/online-room-manager.test.mjs`: **6/6** ✅ · Playwright offline (`match-modes`, `security-csp`): **2/2** ✅.
  - Stress test multipunto de las **14 paletas** (`test-all-skins-multipoint.mts`): **7/7 enfrentamientos con ≥ 2 puntos, 0 crashes, 0 NaN** ✅.
  - E2E real 2 navegadores (`verify-online-p2p.mts`):
    - **WebRTC P2P + Revancha:** `4/4` `match_start` con `transport: 'p2p'`, **`wsGameplayCount: 0`**, **`srvSnaps: { p1: 0, p2: 0 }`**, `0` errores JS/WS/CSP ✅.
    - **Fallback automático a servidor:** sin `RTCPeerConnection` en invitado → `transport: 'server'`, `srvSnaps: { p1: 183, p2: 182 }`, `0` errores ✅.

## Opción 1 — Optimización Online (60 Hz, cero thrash HUD/GPU, predicción de rebote, `sam`) (2026-12-28)

- **Cambios aplicados:**
  - `server/cf-worker/worker.ts`: migrado Durable Object a `global-lobby-sam-v2` con `{ locationHint: 'sam' }` (desplegado en Cloudflare como versión **`0481e97f-0139-4810-b887-25e7c1b28031`**, `204.20 KiB` gzip).
  - `server/sim/server-match-sim.ts` (`499` líneas):
    - Corregido `SNAPSHOT_INTERVAL_MS` de `33` (`48 ms` reales / `20.8 Hz`) a `16` (`60 Hz` en juego activo; `120 ms` en pausa/countdown).
    - Corregida micro-vibración en `updateSymmetricPaddles` (`raw.y` se consume al aplicarse y no empuja hacia atrás contra la dirección actual salvo desfase `> 36 px`).
    - Añadido stub `ballTrail` (el E2E detectó un crash real cuando `BrownController` ocultaba la pelota en su saque online).
  - `src/game/online/guest-ball.ts`: predicción visual de rebote contra paletas alineadas (elimina el pegado + teletransporte), suavizado independiente del framerate para habilidades curvas (`Habu`, `Entaku`, `Zero Shiki`) y reconciliación exponencial (`1 - Math.exp(-deltaMs / 55)`).
  - `src/game/scenes/OnlineGuestGame.ts` (`466` líneas): caché de valores HUD y tintes para evitar `gl.texImage2D` por frame; interpolación continua y lead `<= 35 ms` en paleta rival.
  - `src/game/online/guest-fx.ts`: evita `crystals.map(...)` vacío por frame, evita `setTexture` redundante en Synchro y usa `zeroDirty` para `zeroGraphics.clear()`.
  - `src/game/online/bg-ticker.ts` (`31` líneas): eliminado el loop Web Worker de `16 ms` innecesario en modo servidor autoritativo (mantiene `pauseOnBlur = false` en sala y `resetDelta()` al volver a la pestaña).
- **Métricas en vivo (`wss://pong-online-server.dherrera200106.workers.dev`):**
  - Cadencia de snapshots en juego activo: **`48 ms` (`20.8 Hz`) → `16 ms` p50 / `18 ms` p90 / `23 ms` máx (`60 Hz`, `0` > `35 ms`)**.
  - `activeSimSpeedRatio`: **`0.986×`** · `activeSnapsH: 79 === activeSnapsG: 79`.
  - RTT (`EZE`): **`188–200 ms` (p50 `190 ms`)** — Cloudflare `locationHint: 'sam'` es best-effort y mantuvo la colocación remota en `~190 ms` (si tras probar se busca `< 30 ms`, el siguiente paso es la **Opción 3: WebRTC P2P** con fallback a este servidor).
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · `online-room-manager.test.mjs` **5/5** ✅ · Playwright offline (`match-modes`, `security-csp`) **2/2** ✅ · E2E `Match 1 → Pausa → GameOver → REMATCH → Match 2` (`171`/`169` snaps, `1-0`, `0` errores JS/WS) ✅.

## Fix split-brain Online en revancha, clientes cacheados y `game_over` autoritativo (2026-12-28)

- **Causas raíz encontradas:**
  1. `src/game/scenes/GameOver.ts`: en `match_start` (Revancha), el Host seguía lanzando `'Game'` (simulación local antigua) mientras el Guest lanzaba `'OnlineGuestGame'`, provocando dos partidas paralelas incompatibles.
  2. `server/room-manager.ts` (`handleGameOver`): el servidor seguía aceptando mensajes `game_over` enviados por el cliente y los transmitía a ambos sin detener `ServerMatchSim`.
  3. Sin validación de versión de protocolo: pestañas cacheadas previas a `41af5cd` podían crear/unirse a salas, enviar `game_snapshot` (ignorado silenciosamente) y forzar un `game_over` local.
  4. `src/game/scenes/OnlineGuestGame.ts` (detectado por el nuevo test de revancha): `countdownText` / `countdownBg` destruidos en `shutdown()` no se limpiaban a `undefined` en `init()`/`shutdown()`, lanzando `Cannot read properties of null (reading 'drawImage')` / `glTexture` al reiniciar la escena para la 2ª partida.
- **Correcciones aplicadas:**
  - `shared/online-protocol.ts`, `server/validation.ts`, `src/game/online/client.ts`: añadido `ONLINE_PROTOCOL_VERSION = 2` y `protocolVersion` opcional en `create_room` / `join_room`.
  - `server/room-manager.ts` (`476` líneas, `< 500`) y `server/room-sim-runner.ts` (`129` líneas): rechazo con `INVALID_STATE` (`Outdated game version — reload page (Ctrl+Shift+R)`) si falta o no coincide `protocolVersion`; aviso ante `game_snapshot` de clientes antiguos; `handleGameOver` convertido en no-op; nuevo `finishAuthoritativeMatch()` para transiciones autoritativas desde `ServerMatchSim` y `stopRoom()` en `change_paddles`.
  - `src/game/scenes/GameOver.ts`: en `match_start` ambos roles abren siempre `'OnlineGuestGame'` (inmediato si `document.hidden`).
  - `src/game/scenes/OnlineGuestGame.ts`: limpieza de `countdownBg`, `countdownText` y `disconnectOverlay` en `init()`/`shutdown()`, guardado de `setText` si no cambia y transición inmediata a `GameOver` si `document.hidden`.
  - `src/game/scenes/Game.ts`: guardia de defensa en profundidad en `create()` que redirige a `OnlineGuestGame` si `mode === 'online'`.
- **Verificación:**
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅.
  - `tests/online-room-manager.test.mjs`: **5/5** ✅ (incluye rechazo de `protocolVersion`, aviso en `relayGameSnapshot`, bloqueo de `game_over` del cliente y `finishAuthoritativeMatch`).
  - Playwright offline (`tests/match-modes.spec.ts` + `tests/security-csp.spec.ts`): **2/2** ✅.
  - E2E 2 navegadores `Match 1 → Pausa → GameOver → REMATCH → Match 2` (`verify-online-rematch.mts`): `forbiddenClientMsgs: []`, `p1Count: 195 === p2Count: 195`, marcador/paletas/clon Synchro idénticos (`1-1`, `0:58`), **0 errores JS/WS** ✅.

## Online 100% Servidor Autoritativo (P1 y P2 simétricos a 1 salto) (2026-12-28)

- **Core compartido sin runtime de Phaser:**
  - Creado `src/game/utils/phaser-lite.ts` (`BlendModes`, `PhaserMath`); reemplazados imports de valor de `'phaser'` en `ice-abilities.ts`, `ball-physics.ts`, `synchro-clone.ts`, `rai-controller.ts`, `particles.ts` y `effects/*.ts` (`pink-trajectory.ts` a `import type`, duck-type en `blue-controller.ts`, sin modificar `Game.ts` ni la lógica de física offline).
  - Añadidas emisiones `entaku_charge` / `entaku_launch` (`entaku-controller.ts`) e `ice_shatter` + `sfx` (`ice-controller.ts`).
- **Motor headless en servidor (`server/sim/` + `server/room-sim-runner.ts`):**
  - `server/sim/headless-objects.ts` (`316` líneas): cuerpos 2D con colisión swept anti-tunneling, stubs encadenables de display/graphics, `HeadlessTime` y `HeadlessTweens`.
  - `server/sim/snapshot-builder.ts` (`115` líneas): snapshot autoritativo con `p1.speed`/`p1.stunned` y `p2.speed`/`p2.stunned`.
  - `server/sim/server-match-sim.ts` (`486` líneas): reutiliza los 14 managers/controladores reales de habilidades, entrada simétrica `player_input` (P1 y P2 con tope legal de `y` y `rai_teleport`), pausa con contador `3-2-1`, snapshots `30 Hz` + urgentes en rebotes/goles/pausa.
  - `server/room-sim-runner.ts` (`139` líneas): un solo `setInterval` de `16 ms` que solo corre mientras haya salas en `'playing'`.
  - Integrado en `server/room-manager.ts` (`493` líneas), `server/index.ts` y `server/cf-worker/worker.ts` (`236` líneas; bundle Worker: `1151.30 KiB` / **`203.89 KiB` gzip**).
- **Clientes simétricos:**
  - `MainMenu.ts`: tanto `'host'` (P1) como `'guest'` (P2) abren `OnlineGuestGame`.
  - `guest-input.ts` (`220` líneas) y `OnlineGuestGame.ts` (`411` líneas): parametrizados con `localPlayer: 1 | 2`, enviando `player_input` y prediciendo su propia paleta sin rubber-band mientras el rival se interpola desde el servidor.
- **Verificación:**
  - Los 14 skins de paleta (7 enfrentamientos × 250 frames) en `ServerMatchSim`: **PASS** ✅.
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · `wrangler deploy --dry-run` ✅.
  - `tests/online-room-manager.test.mjs`: **5/5** ✅ · `tests/match-modes.spec.ts` + `tests/security-csp.spec.ts`: **2/2** ✅.
  - E2E simétrico bajo **`80 ms` RTT en ambos jugadores** (`verify-online-symmetric.cjs`): `clientUploadedSnaps: 0`, `p1SnapsCount: 88 === p2SnapsCount: 88`, `p1y: 59.4 === p1StopY: 59.4`, `p2y: 512.1 === p2StopY: 512.1`, pausa desde P2 (`seq 103` en ambos) y reanudación desde P1 con `countdown: true`, capturas idénticas píxel por píxel ✅.

## Compensación de latencia Online para el Invitado (2026-12-28)

- **Protocolo y validación (`shared/online-protocol.ts`, `server/validation.ts`):**
  - Campos opcionales compatibles hacia atrás: `y?: number` en `GuestInputPayload`, y `speed?: number` + `stunned?: boolean` en `snapshot.p2`.
- **Medición de RTT, snapshots urgentes y sync P2 (`src/game/online/client.ts`, `host-bridge.ts`, `scene-api.ts`, `Game.ts`, `input-controller.ts`):**
  - `OnlineClient`: ping cada `3 s` en sala activa (`25 s` fuera) con RTT suavizado (`EWMA 0.7/0.3`, `getRttMs()`).
  - `HostBridge`: snapshot inmediato (`0 ms`) al cambiar el signo de `vx`/`vy` o `isServing` (rebotes/saques/golpes), más `p2.speed` y `p2.stunned`.
  - `InputController`: aplica `y` enviada por el invitado acotada por velocidad legal (`maxStep`), actualizando el collider (`updateFromGameObject()`), y la limpia en `rai_teleport`.
- **Paleta sin rubber-band y pelota extrapolada (`src/game/online/guest-input.ts`, `guest-ball.ts`, `OnlineGuestGame.ts`):**
  - `GuestInputController`: respuesta local `0 ms` a velocidad real (`p2.speed`), envío cada `28 ms` y al soltar la tecla; solo reconcilia en reset de ronda, freeze/stun, teletransporte Rai o tras `240 ms` en reposo.
  - `GuestBallInterpolator`: avanza la pelota cada frame con `(vx, vy)` + proyección de medio RTT (con rebote en paredes y tope en paletas) y decaimiento suave de error residual.
- **Verificación bajo `90 ms` RTT simulado (`verify-online-lagcomp.cjs`):**
  - Paleta derecha: **`guestStoppedY: 142.9` === `hostConvergedP2Y: 142.9` (`driftPx: 0`)**.
  - Pelota: lag promedio reducido de `37.4 px` a `21.8 px` (`1.9 px` en vuelo estable).
  - `tsc --noEmit` ✅ · `typecheck:server` ✅ · `build-nolog` ✅ · `online-room-manager.test.mjs` **5/5** ✅ · `security-csp.spec.ts` **1/1** ✅.

## Fix URL por defecto de Online en Cloudflare Pages (`pong-4lf.pages.dev`) (2026-12-28)

- **Causa raíz:** al abrir `https://pong-4lf.pages.dev` (sin `VITE_WS_URL` en variables de entorno de Cloudflare Pages), `getDefaultServerUrl()` caía en `wss://pong-4lf.pages.dev:3001` y `isStaleGithubPagesWsUrl()` solo limpiaba `.github.io:3001`.
- **Corrección (`src/game/online/settings.ts`):**
  - Añadidos `PROD_DEFAULT_WS_URL = 'wss://pong-online-server.dherrera200106.workers.dev'` e `isLocalOrLanHost()`.
  - En cualquier host público (`pages.dev`, `github.io`, previews) apunta automáticamente al Worker en producción si no hay `VITE_WS_URL`; en `localhost` / LAN sigue usando `ws(s)://<host>:3001`.
  - `isStaleStaticHostWsUrl()` migra automáticamente URLs guardadas en `localStorage` que apunten al puerto `3001` de un dominio público.

## Backend Online en producción: Cloudflare Worker + SQLite Durable Object (2026-12-28)

- **Worker + Durable Object (`server/cf-worker/worker.ts`, `server/cf-worker/wrangler.toml`):**
  - Desplegado en plan Free de Cloudflare como `pong-online-server`: `https://pong-online-server.dherrera200106.workers.dev` / **`wss://pong-online-server.dherrera200106.workers.dev`** (`Worker Startup Time: 16 ms`).
  - Usa `new_sqlite_classes = ["PongLobbyHub"]` (requisito del plan Free), manteniendo las salas **100% en RAM** (0 lecturas/escrituras SQLite durante partidas).
  - Script agregado en `package.json`: `pnpm run deploy:online`.
- **Núcleo compartido compatible con Node y Workers:**
  - `server/room-helpers.ts`: `globalThis.crypto.getRandomValues` en lugar de `node:crypto`.
  - `shared/online-protocol.ts`, `server/validation.ts`, `server/room-manager.ts` (`touchPeer`), `server/index.ts`: mensajes keepalive `ping`/`pong` para evitar desconexión por inactividad de 100 s en Cloudflare.
- **Cliente y despliegue Pages:**
  - `src/game/online/client.ts`: keepalive cada `25 s` + mensajes de error amigables en producción (sin mencionar `pnpm dev:server` fuera de `localhost`).
  - `src/game/online/settings.ts`: descarta URLs obsoletas en `localStorage` que apunten a `*.github.io:3001`.
  - `.github/workflows/deploy-pages.yml`: inyecta `VITE_WS_URL` con `wss://pong-online-server.dherrera200106.workers.dev`.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `wrangler deploy --dry-run` y despliegue real ✅ · smoke test en vivo `wss://` (`/health`, `ping`/`pong`, crear sala `QHXF7B`, unirse, aprobar y pasar a `paddle_select`) ✅ · `tests/online-room-manager.test.mjs` **5/5** ✅ · `tests/security-csp.spec.ts` **1/1** ✅.

## Fix Host en pestaña oculta / sin foco y entrada nativa + predicción en Invitado (2026-12-28)

- **Causa raíz:**
  1. Phaser usa `requestAnimationFrame`; si la pestaña/ventana del Host quedaba oculta o cubierta (muy común al probar en el mismo PC con 2 ventanas/pestañas), el loop del Host caía a `0 FPS` y `MainMenu.startOnlineGame()` quedaba esperando `time.delayedCall(190)` del fade-out.
  2. Incluso llamando `game.loop.tick()`, `TimeStep.smoothDelta` en Phaser recorta `delta` a `16.67 ms` cuando `!inFocus` y ejecutaba renders WebGL completos en segundo plano, dejando al Host en cámara lenta (~0.1×).
  3. En `OnlineGuestGame`, la paleta derecha esperaba 100% al snapshot del Host sin predicción local, y `OnlineOverlayController.hide()` no hacía `blur()` del `<input>`/`<button>` activo del lobby.
- **Solución:**
  - `public/online-ticker.js` (20 líneas, Worker mismo origen compatible con CSP `script-src 'self'`) + `src/game/online/bg-ticker.ts` (126 líneas): mientras hay sala online activa y `document.hidden` o `rAF` lleva `>= 80 ms` parado, avanza simulación y física (`PRE_STEP` → `STEP` → `scene.update` → `POST_STEP`) en sub-pasos `<= 50 ms` a tiempo real (~1.0×) sin render WebGL; además desactiva `game.sound.pauseOnBlur` en online y restaura al salir.
  - `src/game/main.ts`: conecta `attachOnlineBackgroundTicker(game)`.
  - `src/game/scenes/MainMenu.ts`: en `startOnlineGame()`, si `document.hidden === true`, inicia la escena de inmediato sin esperar el fade-out.
  - `src/game/online/online-ui.ts`: `hide()` hace `blur()` del foco DOM dentro del overlay y llama `window.focus()`.
  - `src/game/online/guest-input.ts` (181 líneas) + `src/game/scenes/OnlineGuestGame.ts` (395 líneas): captura `keydown`/`keyup` nativos de `window` en paralelo a Phaser/táctil (envío inmediato de `guest_input`, combo Rai, limpieza en `blur`) y predicción local de `rightPaddle.y` con reconciliación suave contra `snap.p2.y`.
- **Verificación:**
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅.
  - `tests/online-room-manager.test.mjs`: **5/5** ✅ · `tests/security-csp.spec.ts`: **1/1** ✅.
  - E2E con **Host oculto y `requestAnimationFrame` completamente detenido** (`verify-online-hidden-host.cjs`): Host entró en `Game`, completó `3-2-1`, sirvió y rebotó la pelota con `97` snapshots en `4.2s`, reloj `1:00 → 0:59 → 0:58 → 0:57`, `p2.y` movido `300 → 55 → 300`, `0` errores JS/WS/CSP (**PASS**) ✅.

## Fix sincronización Online (`hitFlash` bloqueaba `game_snapshot`) (2026-12-28)

- **Causa raíz:** `ball-physics.ts` asignaba `paddleHitFlashP1/P2 = 180` (ms) y `tezuka-controller.ts` restaba `delta` sin acotar a `0` (quedando negativo para siempre). `HostBridge.sendSnapshot()` enviaba ese valor crudo y `server/validation.ts` rechazaba con `INVALID_MESSAGE` (`hitFlash: min(0).max(10)`), congelando al Invitado (pelota, reloj, marcador y paleta derecha) desde el primer golpe mientras `pause_state` seguía funcionando.
- **Corrección:**
  - `src/game/scenes/game/tezuka-controller.ts`: `paddleHitFlashP1/P2 = Math.max(0, ... - delta)`.
  - `src/game/online/host-bridge.ts`: normalizado `hitFlash` a `[0, 1]` (`/ 180`) y añadidos `clamp`/`safeColorInt` + recorte de longitudes de texto para todos los campos de `game_snapshot`.
  - `server/validation.ts`: rango defensivo `hitFlash: finiteNum.min(0).max(1000)`.
  - `src/game/online/client.ts`: `console.warn('[OnlineClient] server error:', ...)` para que errores de protocolo nunca fallen en silencio.
  - `src/game/scenes/Game.ts`: `this.hostBridge.flushNow()` inicial al crear la escena online.
  - `src/game/scenes/OnlineGuestGame.ts`: listener `window.blur` (limpiado en `shutdown()`) para soltar teclas y evitar movimiento pegado al cambiar de ventana.
- **Verificación:**
  - `tests/online-room-manager.test.mjs`: añadido caso de validación `game_snapshot` (`0.75`, `180` OK; `-1` rechazado) → **5/5** ✅.
  - `node --test` seguridad/proxy/audio: **30/30** ✅.
  - `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅.
  - E2E en vivo 2 navegadores con telemetría WebSocket (`verify-online-sync.cjs`): `0` errores `INVALID_MESSAGE`, `p2.y` movido de `300 → 55 → 300`, reloj `1:00 → 0:57`, marcador `1-1` y capturas lado a lado idénticas (incluyendo clon Synchro) ✅.

## Rediseño CRT Arcade del lobby Online (estilo CHOOSE YOUR PADDLE / SELECT GAME MODE) (2026-12-28)

- **Layout y jerarquía visual (`index.html`, `public/styles/online.css`, `src/game/online/online-ui.ts`):**
  - Eliminado el recuadro compacto; ahora `.online-shell` ocupa `clamp(640px, 82vw, 940px)` con encabezado `ONLINE` (`#c8ff00`) + `LOCAL / LAN MULTIPLAYER` centrado fuera de las tarjetas y capa ambiental de paletas sutiles detrás de la UI (`.online-ambient`, `z-index: 0`, `opacity: 0.14`, oculta `< 1024px`).
  - Misma paleta exacta de `PaddleSelectView` (`#0c0f18`, `#0d1019`, `#2c3242`, `#c8ff00`, `#35d7ff`, `#ff6fb1`) con scanlines CRT sutiles sobre fondo oscuro.
  - Barra horizontal superior (`.online-player-card`) con `NICKNAME (2-16)` amplio + pill `OFFLINE` / `CONNECTING` / `ONLINE` con punto de estado + botón `SERVER`.
  - Banner de error `#online-feedback.is-error` con fondo rojo/naranja semitransparente e icono `!` de advertencia.
  - Tabs diferenciadas `HOST MATCH` / `JOIN MATCH` (sin repetir `CREATE ROOM`), grid simétrico de 2 columnas (`VISIBILITY` 2 tiles / `MATCH MODE` 3 tiles), CTA sólido lima `CREATE ROOM` (atenuado visualmente con `.is-offline` cuando no hay conexión) y pie unificado en un solo botón secundario `BACK (ESC)`.
  - `online-ui.ts`: badge actualizado a `'ONLINE'`/`'CONNECTING'`/`'OFFLINE'` y toggle de `.is-offline` en `#online-overlay`.
  - Cumple reglas: `0` estilos inline, `0` `innerHTML`, `online-ui.ts` `370` líneas y `online.css` compactado por debajo de `500` líneas.
- **Verificación:**
  - `pnpm exec tsc --noEmit` ✅ · `pnpm run build-nolog` ✅.
  - `pnpm exec tsx --test tests/online-room-manager.test.mjs`: **5/5** ✅.
  - `tests/security-csp.spec.ts`: **1/1** ✅.
  - E2E 2 navegadores + móvil horizontal (`844×390`) + captura de estado `OFFLINE`: **PASS con 0 errores** ✅.

## Modo Online: servidor WebSocket local/LAN, lobby y partida 1v1 (2026-12-28)

- **Backend (`shared/online-protocol.ts`, `server/validation.ts`, `server/room-helpers.ts`, `server/room-manager.ts`, `server/index.ts`):**
  - Servidor Node.js + TypeScript + `ws` + `zod` (scripts `pnpm dev:server`, `pnpm start:server`, `pnpm typecheck:server`; escucha `0.0.0.0:3001` e imprime IPs LAN).
  - Salas públicas y privadas con nombre (`3–24` chars), modo (`classic` / `best_of_3` / `tennis`) y código único de **6 caracteres** en mayúsculas generado con `crypto.randomBytes` sin `0/O/1/I`.
  - Aprobación obligatoria del host (públicas y privadas), 1 solicitud pendiente a la vez (`ROOM_BUSY`), rechazo/cancelación, rate limiting por IP/socket, payload máximo `16 KiB`, heartbeat `ping/pong` y limpieza de salas inactivas.
- **Cliente y Lobby Neon Arcade (`src/game/online/settings.ts`, `client.ts`, `online-ui.ts`, `public/styles/online.css`, `index.html`):**
  - Overlay DOM glassmorphism sin estilos inline ni `innerHTML` (solo `textContent` / `createElement`).
  - Nickname (`2–16` chars) y URL del servidor (`ws://` / `wss://`, autodetectada o `VITE_WS_URL`) persistidos en `localStorage` (`pong.online-settings.v1`).
  - CSP actualizada a `connect-src 'self' ws: wss:` en `index.html`, `public/_headers` y `proxy/cloudflare-worker/worker.mjs`.
- **Menú, selección de paletas y partida (`MainMenu.ts`, `MenuView.ts`, `NavigationController.ts`, `PaddleSelectController.ts`, `Game.ts`, `src/game/online/host-bridge.ts`, `guest-fx.ts`, `src/game/scenes/OnlineGuestGame.ts`, `GameOver.ts`, `hud.ts`, `pause-menu.ts`, `pause-controller.ts`, `input-controller.ts`, `touch-game.ts`):**
  - Nueva entrada `ONLINE` en el menú principal.
  - Selección de paletas sincronizada en vivo (Host = P1, Guest = P2, sin repetir paleta).
  - Host autoritativo ejecutando `Game` + las 14 habilidades (envía snapshots ~30 Hz y eventos `game_fx` discretos); Invitado renderiza cancha, HUD con nicknames, clones, cristales, Yips, contador `3, 2, 1`, SFX y efectos visuales en `OnlineGuestGame`.
  - Cada jugador usa `W/S` o `↑/↓` (y `W+S`/`↑+↓` para Rai); en móvil solo se muestra la zona táctil izquierda (`rightZoneMode: 'hidden'`).
  - Pausa global compartida (`PAUSED BY <NICK>`, ambos pueden pausar/reanudar), `F` solo afecta pantalla local, manejo de desconexión, y Game Over con `REMATCH` (voto de ambos), `CHANGE PADDLES` y `LEAVE ROOM`.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run typecheck:server` ✅ · `pnpm run build-nolog` ✅ · `tests/online-room-manager.test.mjs` **5/5** (incluye WebSocket real) ✅ · tests de seguridad/proxy **30/30** ✅ · E2E 2 navegadores reales en modo Online (crear sala pública, unirse, aprobar por nickname, paletas, `match_start`, pausa sincronizada, 0 errores) ✅ · Playwright regresión **6/6** (`capture-mobile-orientation`, `desktop-no-touch-controls`, `match-modes`, `security-csp`) ✅.

## Zero Shiki: zona de activación reducida a 40 px totales (2026-12-28)

- **`src/game/effects/zero-shiki.ts`:**
  - `ZERO_SHIKI_HALF_WIDTH` reducido de `40` a `20` (ancho total de **`40 px`**, `x = 380..420`, equivalente a 2 diámetros de pelota). Actualizado comentario descriptivo.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run build-nolog` ✅.

## Fix devolución de Habu contra paletas clon (Clone Technique y Synchro) (2026-12-28)

- **Causa raíz:**
  - En `DarkGreenController` (*Clone Technique*), la comprobación discreta `overlapsBall()` permitía *tunneling* cuando *Habu* se mueve a alta velocidad en sus tramos Bézier (`HABU_MAX_VELOCITY = 1600 px/s`).
  - En `Synchro` (paleta amarilla), `handleSynchroHit()` no cancelaba *Habu* y `YellowController.bindBall()` dependía solo del signo instantáneo de `velocity.x` (que puede retroceder en los bucles de *Habu*), además de poder sufrir *tunneling* con el collider discreto.
- **Corrección (`src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/dark-green-controller.ts`, `src/game/scenes/game/yellow-controller.ts`, `src/game/scenes/Game.ts`):**
  - Añadida detección continua de colisión (CCD segmento vs. AABB expandida) en `DarkGreenController.update()` y `YellowController.updateClone()` (eliminado `overlapsBall()` no usado y limpiado BOM en `ball-physics.ts`).
  - Extraído `BallPhysics.cancelHabuOnCloneHit()` compartido por `handleDarkGreenCloneHit()` y `handleSynchroHit()`, usando `habuBaseSpeed` y `impactY` exacto del impacto y habilitando `Shukuchiho` tras la devolución.
  - En `YellowController`, `bindBall()` y el chequeo CCD interceptan también `purpleAbilities.isHabuActive() && getShotOwner() !== owner`, con cooldown de `120 ms` para evitar doble rebote.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run build-nolog` ✅ · pruebas de vuelo real en Playwright (Purple vs Clone Technique y Purple vs Synchro, 0 errores) ✅.

## Eighth Consciousness / Clone Technique / Habu y +20% velocidad gris (2026-12-28)

- **+20% velocidad de tiro gris (`src/game/config/abilities.ts`, `src/game/scenes/game/ball-physics.ts`):**
  - Añadido `ABILITIES.GRAY.SHOT_SPEED_BOOST = 0.20`; aplicado a `hitSpeed` en `handlePaddleHit()` (con el tope normal `BALL_MAX_SPEED` / `SUDDEN_DEATH_MAX_SPEED`). Las 4 bolas fantasma heredan automáticamente el `+20%` al generarse desde `body.velocity`.
- **Fantasmas eliminan clones de Clone Technique (`src/game/effects/eighth-consciousness.ts`, `src/game/scenes/game/gray-controller.ts`, `src/game/scenes/game/dark-green-controller.ts`):**
  - Añadido `DarkGreenController.destroyCloneOnHit(x, y, radius)` (chispas + `paddle_hit` + destrucción del clon).
  - En `EighthConsciousnessEffect.update()` se comprueba el fade de `3/4` **antes** de `onCloneHit` y `hitsPaddle`, de modo que solo los fantasmas aún visibles eliminan clones al impactarlos y se desactivan individualmente.
- **Habu devuelto por clones (`src/game/scenes/game/purple-controller.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/dark-green-controller.ts`):**
  - Añadido `PurpleController.clearEffects()` y `break;` tras rebote contra clon en `DarkGreenController.update()`.
  - `handleDarkGreenCloneHit()` cancela Habu activo/armado (`endHabu`, `endShot`, `purple.clearEffects()`), usa `habuBaseSpeed` (evitando picos de la tangente Bézier) y devuelve la bola hacia el rival sin recaptura.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run build-nolog` ✅ · verificación funcional Playwright Casos A y B (Gray vs Dark Green + Purple Habu vs Dark Green, 0 errores) ✅.

## Contador 3-2-1 al alternar pantalla completa y salir de pausa (2026-12-28)

- **Pantalla completa (`src/game/ui/neon.ts`, `src/game/ui/touch-shared.ts`, `src/game/ui/touch-game.ts`, `src/game/scenes/Game.ts`):**
  - `bindFullscreenKey(scene, onToggle?)` y `TouchControlCallbacks.onFullscreenToggle` invocan `Game.onFullscreenTriggered()` al pulsar `F` o `#fullscreen-btn-mobile` durante la partida (sin afectar `MainMenu`/`GameOver` ni toques normales de paletas).
- **Contador sin reinicio (`src/game/scenes/game/match-controller.ts`, `src/game/scenes/game/scene-api.ts`):**
  - Añadido `countdownMode: 'serve' | 'resume'` junto con `startResumeCountdown()`, `resumeServeCountdown()`, `cancelCountdownOverlay()`, `hasPendingServeDelay()`, `startPendingServeCountdown()` y `clearServeDelayTimer()`.
  - En modo `'resume'` se congelan física, reloj de partido, `s.time.paused = true` y `s.tweens.pauseAll()` sin reiniciar posiciones, velocidades, puntaje ni `hud.status`; al terminar se reanuda exactamente desde el estado congelado.
  - Se guarda el timer de `SERVE_DELAY_MS` en `MatchController` para evitar dobles contadores si se pausa o pulsa `F` tras un gol.
- **Pausa durante contador y contador al salir (`src/game/scenes/game/pause-controller.ts`):**
  - `pauseGame()` y `togglePause()` ahora permiten pausar incluso con `isCountdown === true` (con `P`, `ESC` o `#pause-btn-mobile`), cancelando el overlay y preservando `isServing`/`nextServeDirection`.
  - `resumeGame()` muestra siempre el contador `3, 2, 1` (`serve` si había espera/saque, `resume` si había peloteo) y vuelve a mostrar los controles táctiles para poder pausar también durante ese contador.
  - `pauseGame()` congela `s.time.paused = true` y `s.tweens.pauseAll()`, y `hidePauseMenu()` / `Game.shutdown()` los restauran y limpian el timer pendiente.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run build-nolog` ✅ · Playwright regresión **6/6** (`capture-mobile-orientation`, `desktop-no-touch-controls`, `match-modes`, `security-csp`) ✅ · verificación funcional de casos 1–4 (PC y móvil, 0 errores) ✅.

## Fix ciclo de vida `Game.shutdown()` y callback de pausa móvil (2026-12-24)

- **Ciclo de vida `Game` (`src/game/scenes/Game.ts`, `src/game/scenes/game/purple-controller.ts`, `src/game/scenes/game/pause-controller.ts`):**
  - Suscrito `this.events.once('shutdown', this.shutdown, this)` en `Game.create()` (antes `shutdown()` nunca se ejecutaba al salir de `Game`, dejando `touchUiState.gameCallbacks` vivo en `GameOver`/`MainMenu`).
  - Centralizada en `shutdown()` la limpieza de controladores y efectos (añadiendo `brown.destroy()` y nuevo `purple.destroy()` con guardia nula en `restoreMaxVelocity()`), eliminando la duplicación en `restartGame()` y `goToMenu()`.
  - Reiniciados `raiHeldP1`/`raiHeldP2` y `raiComboFiredP1`/`raiComboFiredP2` en `init()` y `shutdown()`.
  - `PauseController.hidePauseMenu()` ahora oculta controles táctiles (`hideTouchControls()`) en vez de mostrarlos al abandonar la escena.
- **Pausa móvil (`src/game/ui/touch-game.ts`):**
  - `initPauseButton()` invoca `touchUiState.gameCallbacks?.onPause()` en lugar del parámetro `cb` capturado en la primera partida, respetando `clearOrientationCallbacks()`.
- **Verificación:** `tsc --noEmit` ✅ · `pnpm run build-nolog` ✅ · `node --test` **30/30** ✅ · Playwright **8/9** en verde (`tests/white-rai.spec.ts` falla de forma preexistente porque aún prueba doble toque y Rai cambió a `W+S` simultáneo el 2026-12-22).

## Seguridad: actualización de Vite, endurecimiento del Worker y CI (2026-12-24)

- **Dependencias (`package.json`, `pnpm-lock.yaml`):**
  - Actualizado `vite` de `6.4.5` a `6.4.6` (`^6.4.6`) para remediar **CVE-2026-140097 / GHSA-p4f5-76q4-ffq7** (crítica, RCE en servidor de desarrollo expuesto a red).
  - Movido `terser` (`^5.51.3`) de `dependencies` a `devDependencies`.
- **Reverse proxy Cloudflare Worker (`proxy/cloudflare-worker/worker.mjs`, `worker.test.mjs`, `README.md`):**
  - Restringidos métodos HTTP a `GET` y `HEAD` (`405 Method Not Allowed` con `Allow: GET, HEAD` y cabeceras de seguridad para el resto).
  - Validación de rutas en `buildTargetUrl()`: rechaza `..` (crudo, URL-normalizado, codificado y doble-codificado `%2e%2e`/`%252e%252e`), `\` y NUL (`\0`) con `400`/`403`, y verifica contención dentro de `ORIGIN_URL` + `ORIGIN_BASE_PATH`.
  - Lista blanca de cabeceras salientes (`Accept`, `Accept-Encoding`, `Accept-Language`, `Cache-Control`, `If-Modified-Since`, `If-None-Match`, `Pragma`, `Range`); ya no reenvía `Cookie`, `Authorization` ni `Host`.
  - `redirect: 'manual'` con reescritura segura de `Location` únicamente dentro de `ORIGIN_URL + ORIGIN_BASE_PATH` (bloqueando redirecciones externas con `502`).
  - Limpieza de `Set-Cookie`, `Access-Control-Allow-Origin` y cabeceras hop-by-hop de respuesta; CSP completa equivalente a `public/_headers` (incluyendo `frame-ancestors 'none'`) en todas las respuestas y errores (`400`/`403`/`405`/`502`).
- **CI y servidor de capturas:**
  - `.github/workflows/deploy-pages.yml` y `docs/deployment.md`: actualizado `node-version` de `20` a `22` (alineado con `wrangler@4.172.1`).
  - `tests/_capture-server.js`: corregida regex de unidad Windows a `/^\/?[a-zA-Z]:[\\/]/`.
- **Alcance:** sin cambios en `src/`, `index.html` ni `public/` (los bugs funcionales y de juego quedan pendientes para revisar uno a uno).
- **Verificación:** `pnpm audit` (0 vulnerabilidades) ✅ · `pnpm exec tsc --noEmit` ✅ · `pnpm run build-nolog` ✅ · `wrangler deploy --dry-run` ✅ · `node --test` **30/30** ✅.


## Paleta verde esmeralda (Tezuka Zone): buff de atracción contra habilidades (2026-12-23)

- **Atracción natural desde la mitad del campo (`src/game/logic/tezuka-zone.ts`, `src/game/scenes/game/tezuka-controller.ts`):**
  - Reutiliza `hasImprintedBallEffect()` y `cancelImprintedBallEffects()` expuestos en `GameScene`.
  - Solo comienza al cruzar la mitad del campo (`x <= 400` para P1, `x >= 400` para P2), conserva estrictamente la rapidez escalar (sin ralentizar), escala la curva con `(currentSpeed / 400)^1.2 * (0.35 + 0.65 * proximity)` y cancela gradualmente el efecto previo al entrar de lleno en la zona (`proximity >= 0.45`).


## Paleta marrón (Higuma Otoshi): lista actualizada de habilidades (2026-12-23)

- **`hasImprintedBallEffect()` / `cancelImprintedBallEffects()`** (`src/game/scenes/game/ball-physics.ts`):
  - **Quitados del disparo:** *Iron Pole Strike*, *Temporal Difference Hell*, *Zero Shiki Drop / Serve* y *Bloodshot* (solo permanece `isKnuckleActive()` de la paleta roja).
  - **Añadidos (detección y cancelación):** *Hadoukyū* (`hadoukyuShotActive` + `hadoukyuAura.end`), *Ka* (`isKaShotActive` + `endKaShot` + `kaFire.clearEffects`) y *Rai Shot* (`isRaiShotActive` negra/blanca + `endRaiShot` + `rai.clearEffects`).
  - **Prioridad sobre Tsubame/Hakugei:** `brownHigumaCandidate = isBrownHitter && !isServeHit` permite que *Higuma Otoshi* se active siempre que devuelva una de esas habilidades (sin importar si había un efecto marrón previo), evitando que *Tsubame Gaeshi* o *Hakugei* se activen en ese golpe.
  - **Prioridad sobre Tsubame/Hakugei:** `brownHigumaCandidate = isBrownHitter && !isServeHit` permite que *Higuma Otoshi* se active siempre que devuelva una de esas habilidades (sin importar si había un efecto marrón previo), evitando que *Tsubame Gaeshi* o *Hakugei* se activen en ese golpe.


## Paleta verde esmeralda: Zero Shiki Drop y Zero Shiki Serve (2026-12-23)

- **Nuevo módulo (`src/game/effects/zero-shiki.ts`):**
  - Se arma en cada golpe de la paleta verde esmeralda (`skin === 'green'`), **incluyendo el saque** (`Zero Shiki Serve`).
  - Se activa al tocar la pared superior o inferior dentro de la zona central `x = 400 ± 40 px` (`ZERO_SHIKI_HALF_WIDTH = 40`). *Iron Pole Strike* usa ahora `x = 400 ± 70 px` (`PinkTrajectory.ZONE_HALF_WIDTH = 70`).
  - **Mayor prioridad:** en `ball-physics.ts` (`updateWalls`) se evalúa antes que todas las demás habilidades de pared; al activarse ejecuta `cancelImprintedBallEffects()` y mantiene control exclusivo sobre la pelota.
  - **No rebota y rueda en reversa (`0.5 s`):** al activarse en la pared, queda pegada a ella (`vy = 0`), retrocede en reversa (`reverseVx`) levantando polvo y marca de derrape hasta llegar a `0` en `ZERO_SHIKI_STOP_MS = 500 ms`, permanece visible detenida `350 ms` (`ZERO_SHIKI_HOLD_MS`) y luego concede el punto al dueño (`s.scorePoint(scorer)`).
- **Integración:** `src/game/scenes/game/scene-api.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/match-controller.ts`.


## Paleta naranja (Hadoukyū): ángulo ±15° y rebote en pared (2026-12-23)

- **`ABILITIES.ORANGE.HADOUKYU_ANGLE_BOOST`** (`src/game/config/abilities.ts`): cambiado de `Math.PI / 18` (`±10°` continuo) a `Math.PI / 12` (`+15°` o `-15°` exactos, aleatorio).
- **Rebote en pared (`handleHadoukyuWallBounce` en `src/game/scenes/game/ball-physics.ts`):** reduce la velocidad en un **20%** (`HADOUKYU_WALL_SPEED_REDUCTION: 0.20`), apaga el efecto visual (`hadoukyuAura.end`) y limpia el estado del tiro.


## Paleta roja: Bloodshot simplificado a solo Sangrado (2026-12-23)

- **`src/game/logic/red-abilities.ts`:** eliminados los stacks temporales de *Sangre* (`bloodshotStacks`/`bloodshotTarget`); ahora solo existen los stacks de **Sangrado** (`bloodshotPermStacks`, máx `3`, `-10%` velocidad por stack).
  - Cada golpe directo rojo suma `+1` stack de Sangrado.
  - Cada rebote en pared de un tiro rojo reduce `1` stack (`resetBloodStacksByBounce`), independientemente de si se activó Phantom Ball; al llegar a `0`, se limpia `bloodshotPermTarget`.
- **`src/game/scenes/game/red-controller.ts`:** `updateBloodshotVisual()` lee solo `bloodshotPermStacks`/`bloodshotPermTarget` y deja la paleta sin tinte cuando hay `0` stacks.


## World of Ice: congelación 0.8 s con reducción a la mitad por rebote en pared (2026-12-23)

- **`ABILITIES.ICE.FREEZE_DURATION_MS`** (`src/game/config/abilities.ts`): reducido de `1000` a `800` ms (`0.8 s`).
- **`IceAbilitiesManager.halveFreezeTimer()`** (`src/game/logic/ice-abilities.ts`): divide a la mitad `freezeRemainingMs` (si baja de `10 ms`, descongela limpiamente). Se invoca en ambos rebotes de pared dentro de `src/game/scenes/game/ball-physics.ts`.


## Paleta azul (Yips): botones móviles invertidos y parpadeo realista (2026-12-22)

- **Botones táctiles invertidos visualmente:** añadido `.touch-zone.is-inverted { flex-direction: column-reverse; }` en `public/styles/touch-game.css` y `setTouchZoneInverted(player, inverted)` en `src/game/ui/touch-game.ts` (sin estilos inline). `BlueController` invierte la zona del rival al cumplirse `YIPS_INVERT_AFTER_MS` y la restaura en `clearEffects()`/`destroy()`.
- **Parpadeo cinematográfico tipo ojo (`src/game/scenes/game/blue-controller.ts`):** usa una `CanvasTexture` (`400×300` escalada a pantalla completa) con apertura **circular** y gradiente radial desenfocado (`destination-out`, `r = max(w, h) * 0.68 * o^0.88`), ligero descenso vertical (`cy = 0.50 -> 0.58`), atenuación progresiva y pausa cerrada de `85 ms` (`Cubic.In` / `Cubic.Out`).


## Paleta naranja: nuevo efecto visual de Hadoukyū (2026-12-22)

- **`src/game/effects/hadoukyu-aura.ts`:** actualizado a pelota **azul-celeste incandescente** (`0x80f4ff` + halo azul/cian/blanco) con efecto de **ruptura espacial por alta velocidad**:
  - Cono sónico Mach en 3 capas (`0x0044ff`, `0x00b7ff`, `0xd8f8ff`).
  - Anillos de choque elípticos dejados atrás en la estela (`WakeRing`).
  - Ráfaga intensa de líneas de velocidad blancas/celestes/azules y grietas angulares detrás de la bola.
  - Mantiene la misma API pública (`begin`, `update`, `end`, `destroy`).


## Rai: activación simultánea W+S / UP+DOWN en teclado y móvil (2026-12-22)

- **Teclado (`src/game/scenes/Game.ts`):** se reemplazó el doble toque por pulsación simultánea `W + S` (P1) o `UP + DOWN` (P2), usando `raiHeldP1`/`raiHeldP2` y guardas `raiComboFiredP1`/`raiComboFiredP2` para disparar una sola vez por combinación hasta soltar alguna tecla. En 1P ambos pares siguen mapeando a P1 vía `triggerRaiTeleport`.
- **Móvil (`src/game/ui/touch-game.ts`):** se trackean `upHeld` y `downHeld` de forma independiente en `setupPlayerTouchZone`; al presionar ambos botones táctiles a la vez se dispara `onRaiTap` una sola vez (`raiComboFired`) hasta soltar cualquiera de los dos.


## Paleta morada: nueva física de látigo Ohabu con bucles reales (2026-12-22)

- **Física en 3 tramos Bézier (`src/game/scenes/game/purple-controller.ts`):** se reemplazó la oscilación `along`/`perp` (que nunca retrocedía) por 3 curvas Bézier cúbicas encadenadas desde la mitad del campo hasta la línea rival, acotadas dentro de la cancha:
  1. Primer tramo con **bucle que retrocede y se cruza** sobre su propia estela (`flashAtEnd: true`).
  2. Segundo tramo con **giro en horquilla brusco** cruzando el lazo anterior (`flashAtEnd: true`).
  3. Tercer tramo de **latigazo rápido** hacia la paleta rival saliendo por la tangente final en dirección `forwardDir`.
- **Velocidad -50%:** se escaló `speedFactor` y `outSpeed` por `0.50` (antes `0.60`) para que tanto el recorrido de los 3 tramos como el disparo final sean 50% más lentos.


## Paleta rosa: Iron Pole Strike y nuevo Tightrope Walking (2026-12-22)

- **Renombre a Iron Pole Strike:** la habilidad previa de zona central (paseo vertical en la red `x = 400` + arco de salida `+50%`) pasó de `Tightrope Walking` a **`Iron Pole Strike`** en `pink-trajectory.ts`, `scene-api.ts`, `Game.ts`, `ability-controller.ts` y `ball-physics.ts` (`IRON_POLE_STRIKE_OUTPUT_SPEED_MULTIPLIER`, `isIronPoleStrikeShotActive`, `getPinkIronPoleStrikeActive`, `setPinkIronPoleStrikeActive`).
- **Nuevo Tightrope Walking (`src/game/scenes/game/pink-trajectory.ts`):**
  - Se arma en cada golpe de la paleta rosa (`armTightropeWalking(forwardDir)`).
  - Al cruzar la mitad del campo (`x = GAME_WIDTH / 2`), solo se omite si el primer rebote contra pared cae **pasando los 3/4 del campo** hacia el rival (`>= 600` o `<= 200`); en caso contrario invierte su ángulo vertical (`-vy`) manteniendo siempre el sentido horizontal hacia el rival (`Math.abs(vx) * forwardDir`).
  - **Exclusión mutua:** `tightropeShotActive`, `ironPoleStrikeShotActive` y `temporalDiffHellShotActive` impiden que Tightrope Walking se active si Iron Pole Strike o Temporal Difference Hell están activos en ese tiro.


## Paleta gris (estallido anime) y World of Ice (rotura al anotar punto) (2026-12-22)

- **Paleta gris (`src/game/effects/eighth-consciousness.ts`, `src/game/effects/eighth-consciousness-burst.ts`):**
  - Se conservan solo **5 bolas con el diseño actual (`neon-ball`)**: 1 bola real elegida aleatoriamente entre 5 direcciones amplias (`-0.56` a `+0.56 rad`) y 4 fantasmas con trayectoria curva/ondulada dinámica (`curveAmp`/`curveFreq`).
  - Los fantasmas se desvanecen progresivamente por posición horizontal hasta desaparecer por completo al cruzar los **3/4 de la pantalla** hacia el lado rival (`GAME_WIDTH * 0.75` o `0.25`).
  - `EighthConsciousnessBurst` mantiene únicamente el destello radial y las líneas de velocidad cian/esmeralda/blanco al golpear (`380 ms`).
- **World of Ice (`src/game/scenes/game/match-controller.ts`):**
  - En `scorePoint()` se rompen todos los cristales con `shatterAllWithoutRespawn()` reproduciendo `worldOfIce.playShatter()` e `ice_crush`.
  - En `startCountdown()` también se asegura `shatterAllWithoutRespawn()` para que ningún cristal aparezca nunca durante el saque inicial de la paleta celeste.


## Mejora visual del selector de paletas 2P (2026-12-22)

- **Revertido a diseño limpio original conservando solo los icPoonos:** se restauraron `PaddleSelectView.ts` y `PaddleSelectController.ts` al layout/marcos/título/botón `BACK (ESC)` originales (sin retícula de fondo, corchetes ni marcos adicionales).
- **Iconos conservados (`PaddleSelectDecor.ts`):** se mantiene `drawRetroPaddle` con bisel luminoso, sombra de volumen, reflejo metálico para `black` y halo sutil tras los iconos en las tarjetas P1/P2 y en el roster `2×7`.


## Paleta morada: rediseño visual de Habu / Ohabu (2026-12-19)

- **Renderizador (`src/game/effects/habu-visuals.ts`):**
  - Cinta amarilla cónica y fluida suavizada con spline cuadrática de punto medio en 3 capas aditivas (halo `0xffe033`, cuerpo `0xfff352` y núcleo `0xffffdd`).
  - Destellos estelares asimétricos de 12 rayos con halo/cuerpo/núcleo blanco en cada quiebre/impacto (más amplios al iniciar: `44`, y `38` en cada giro).
  - Bola estirada en óvalo dorado brillante orientada según la dirección de velocidad.
- **Controlador (`src/game/scenes/game/purple-controller.ts`):** delega el renderizado a `HabuVisuals` y añade ligero retroceso longitudinal en los giros (`along = forwardSpeed * (0.16 + 1.05 * sin(u*π) - 0.24 * sin(2u*π))`) para lograr horquillas y lazos más marcados estilo *Ohabu!*.


## Paleta dorada: visualización de Entaku Shot (2026-12-18)

- **Secuencia en 3 fases y eliminación del resorte (`src/game/effects/entaku-visuals.ts`, `src/game/scenes/game/entaku-controller.ts`):** se eliminó el movimiento de bucle tipo resorte (`along`/`perp` con cicloide) y se ordenó el efecto en el orden exacto de referencia:
  1. **Carga breve en pared (`charging`, `220 ms`):** la bola se detiene momentáneamente al rebotar pasada la línea anticipada mientras gira el anillo de 10 ecos amarillos con neblina luminosa y acelera su rotación.
  2. **Salida con vórtice espiral (`launched` inicial):** al terminar la carga, la bola sale disparada en línea recta a velocidad potenciada (`ENTAKU_MAX_FORWARD_SPEED`) y se dispara el vórtice espiral dorado de 8 brazos.
  3. **Malla persistente y recorrido por curva aleatoria (`launched` continuo):** la malla de 8 curvas Bézier cúbicas (2 familias opuestas × 4) se ancla en espacio de mundo desde el punto de rebote hasta el lado rival (`PADDLE_MARGIN`) y permanece dibujada hasta que la bola sea devuelta por una paleta (`onPaddleHit`). Al salir, la pelota elige aleatoriamente 1 de las 8 curvas y viaja sobre ella mediante `evalEntakuCurve`, mientras todas muestran cabezas brillantes simulando la división.
- **Velocidad de salida a la mitad:** `ABILITIES.GOLD.ENTAKU_MAX_FORWARD_SPEED` pasa de `960` a `480` en `src/game/config/abilities.ts`.
- **Área de dibujo al 75%:** en `src/game/effects/entaku-visuals.ts` (`buildWorldLattice`), el rango vertical y la amplitud `arch` de la malla se escalan a `0.75` centrado verticalmente en la cancha.


## Paleta naranja: aura celeste de Hadoukyū (2026-12-18)

- **Animación (`src/game/effects/hadoukyu-aura.ts`, nuevo):** al golpear Hadoukyū la bola se tiñe de celeste (`HADOUKYU_TINT = 0x7dd3fc`) y se envuelve en pulsos concéntricos, destellos radiales giratorios, núcleo sobreexpuesto, estelas alineadas con la trayectoria y un anillo perpendicular: sensación de velocidad y potencia desproporcionada. Blend aditivo, depth 5.8 (bajo la bola).
- **Ciclo de vida:** se enciende en `handlePaddleHit()` cuando golpea la naranja (`hadoukyuVisualStart`); se apaga (`end()` → `ball.clearTint()`) cuando el rival devuelve (`hadoukyuVisualEnd`, mismo punto donde `hadoukyuShotActive` pasa a `false`), al servir, en `stopBall()` (punto/cuenta regresiva), al cambiar de paleta y al salir de escena. La física de Hadoukyū (+boost proporcional al centro, ángulo aleatorio y ralentización de la rival) no se modificó.
- **Config:** `ORANGE.HADOUKYU_TINT`, `HADOUKYU_GLOW` y `HADOUKYU_CORE`.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/effects/hadoukyu-aura.ts` (nuevo), `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/game/ability-controller.ts`, `src/game/scenes/game/match-controller.ts`.
- **Verificación:** `npx tsc --noEmit` OK; `pnpm run build-nolog` OK.

## Paleta negra: Fu como golpe de saque + corte de viento (2026-12-18)

- **Corrección de Fu:** el +30% ya NO se aplica a la velocidad del saque en `serveBall()` (antes 400 → 520; 500 → 650 en muerte súbita). Ahora se aplica en `handlePaddleHit()` solo si `isServeHit` (`s.serveInFlight`, el primer golpe de la pelota) **y quien golpea es la negra** (`isBlackHitter`). Es decir: Fu se activa cuando la negra **recibe** el saque y lo devuelve; si la negra es quien sirve, el primer golpe lo hace el rival y Fu no aplica. (Descartada una primera versión que miraba al servidor y terminaba boosteando a la blanca). La velocidad del golpe sale de `s.currentBallSpeed` (500) → **650** con Fu (tope `BALL_MAX_SPEED`); el saque en sí queda en 400 (500 en muerte súbita). Ka y Fu son excluyentes (`!isServeHit` vs `isServeHit`).
- **Animación (`src/game/effects/fu-wind.ts`, nuevo):** "corte de viento" al golpear el saque: onda de choque expansiva desde el impacto, cuchilla perpendicular a la trayectoria que crece y se apaga (~520 ms), estelas que se quedan atrás de la bola con leve ondulación y halo de velocidad. Paleta plata/blanco (misma gama que el aura negra), blend aditivo. Se limpia al cambiar de paleta, al iniciar la cuenta regresiva, al terminar el punto y al salir de escena.
- **Config:** Fu pasa a tener `FU_WIND_DURATION_MS = 520` y colores `FU_WIND_OUTER/MID/CORE`.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/effects/fu-wind.ts` (nuevo), `src/game/scenes/Game.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/game/ability-controller.ts`, `src/game/scenes/game/match-controller.ts`.
- **Verificación:** `npx tsc --noEmit` OK; `pnpm run build-nolog` OK.

## Paleta Forest (dark_green): Clone Technique reconfigurado (2026-12-18)

- **Spawning por golpe del rival:** antes de los 40 s se genera **1 clon** por golpe; a partir de los 40 s se generan **2 clones** por golpe. Las posiciones siguen siendo aleatorias (X en el campo del dueño, Y con huecos para la bola). Se eliminó el spawn automático por tiempo (antes cada 6 s, `CLONE_SPAWN_INTERVAL_MS`) para que los clones solo aparezcan por golpe del rival o por devolución nuestra.
- **Clon de devolución (eco):** a partir de los 20 s, cada vez que la paleta Forest devuelve la bola se limpian los clones existentes (comportamiento previo, sin cambios para los clones aleatorios) y se genera **un clon nuevo a la altura (Y) de nuestra paleta en ese instante**, con **X aleatoria** en nuestro campo. Ese clon se elimina en la siguiente devolución, al ser reemplazado por el nuevo (misma limpieza de siempre). Antes de los 20 s la devolución solo limpia clones, sin generar eco.
- **Regla de distancia:** todo clon guarda al menos `CLONE_MIN_GAP = 40` px libres entre bordes respecto a los demás clones y a la paleta original. Se considera separado si dista lo suficiente en **X o en Y** (`sepX = PADDLE_WIDTH + gap = 54`, `sepY = PADDLE_HEIGHT + gap = 150` entre centros). El rango X de spawn se ajusta para garantizar ya la separación horizontal de la paleta original (P1: 86..330, P2: 470..714) y se prueban hasta 24 posiciones aleatorias; si no hay sitio se cae al mayor hueco vertical. El clon eco, que comparte Y con la paleta, queda separado de ella por X.
- **Sin cambios:** el clon se sigue eliminando al chocar con la bola (`handleDarkGreenCloneHit`/`deflectBallFromClone`), el máximo sigue siendo `CLONE_MAX = 4`, y los rebotes de clones no cuentan como "devolución nuestra" (solo `onOriginalPaddleHit`).
- **Tiempo:** umbrales medidos sobre `s.elapsedMs` (reloj de partido), igual que Yips de azul.
- **Config:** `src/game/config/abilities.ts` → nuevos `DOUBLE_CLONE_AFTER_MS = 40000`, `ECHO_CLONE_AFTER_MS = 20000` (sustituyen a `CLONE_SPAWN_INTERVAL_MS`) y `CLONE_MIN_GAP = 40`.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/dark-green-controller.ts`.
- **Verificación:** `npx tsc --noEmit` OK.

## Paleta negra: visualización curva de Rai y trayectoria de rayo (2026-12-17)

- **Ka en llamas (`src/game/effects/ka-fire.ts`):** cada vez que se activa Ka en un golpe normal de la paleta negra (`!isServeHit && !triggeredRaiShot`), la bola se enciende en fuego con estallido inicial (`playIgnite`), corona ígnea parpadeante, lenguas de fuego curvas hacia atrás, estela de partículas (núcleo amarillo → naranja → rojo) y brasas. Se apaga al devolver el rival, en saque, fin de partido o cambio de paleta.
  - **Archivos:** `src/game/effects/ka-fire.ts`, `src/game/logic/black-abilities.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/ability-controller.ts`.


- **Arcos de Rai curvos (`src/game/effects/rai-lightning.ts`):** se reemplazó el ruido aleatorio por vértice (que generaba puntas en los bordes de las cintas) por una ondulación armónica suave sobre curvas Bézier cúbicas con perfil redondeado (`sin^0.72`), manteniendo las 3 pasadas aditivas (`0x1f4fff`, `0x35e9ff`, `0xffffff`).
- **Trayectoria curva del Rai Shot (`src/game/scenes/game/rai-controller.ts`):** se sustituyó el cambio brusco de dirección vertical (`raiFlipMs >= 85` con `±1`) por una onda armónica continua (`Math.cos(raiWaveAngle)`, `RAI_WAVE_OMEGA = Math.PI / 0.095`), haciendo que cada cresta y valle sea una curva fluida sin puntas y con rebote suave en bordes.
- **Estela visual tipo rayo:** se eliminó el estampado repetido de remolinos de paleta sobre la bola; ahora la trayectoria registra `trailPoints` suavizados con spline cuadrática de punto medio, 3 capas de plasma (azul/cian/blanco), dos filamentos eléctricos serpenteantes, bifurcaciones curvas tipo rayo y corona eléctrica en la bola.
- **Archivos:** `src/game/effects/rai-lightning.ts` (473 líneas), `src/game/scenes/game/rai-controller.ts` (223 líneas).


## Ka (paleta negra): activación por centro + desvío 15° alternado (2026-12-17)

- **Activación:** Ka ya no se dispara en cualquier golpe de la paleta negra; solo se activa cuando el impacto es centrado (`Math.abs(relativeImpact) <= ABILITIES.BLACK.KA_CENTER_THRESHOLD`, default `0.22`).
- **Efecto al activar:** mantiene boost de velocidad de Ka (+20%) y debilitación del rival, y además aplica un desvío angular de `ABILITIES.BLACK.KA_ANGLE_DEG` (15°) cuyo signo se alterna en cada activación (`BlackAbilitiesManager.consumeKaAngleSign()`) para dificultar la lectura/recepción.
- **Consistencia:** Ka no se activa en saque ni cuando se dispara Rai Shot; el efecto de fuego (`ka-fire.ts`, trabajo en curso presente en el árbol) queda enganchado a `kaActivated` (centro) en `src/game/scenes/game/ball-physics.ts`.
- **Config:** añadidos `KA_CENTER_THRESHOLD` y `KA_ANGLE_DEG` en `src/game/config/abilities.ts`.
- **Verificación:** `pnpm run build-nolog` OK.

## Fix Rai en 2 jugadores + auditoría de activación por lado (2026-12-17)

- **Bug (2P, paleta negra, Rai):** en `src/game/scenes/Game.ts` los listeners de Rai para flechas estaban registrados como `keydown-ArrowUp/ArrowDown` (nombres no válidos en Phaser), por lo que el doble toque con flechas nunca disparaba `onRaiKey`. En 2 jugadores esto bloqueaba a P2 (flechas) y en 1P también bloqueaba activar Rai con flechas. Corregido a `keydown-UP/DOWN` (mismo patrón que la navegación de pausa).
- **Efecto:** Rai (teletransporte + arm/shot) queda activable por ambos lados: P1 con `W/S` y P2 con `↑/↓` en 2P; en 1P siguen funcionando ambas teclas porque `onRaiKey` mapea a P1 cuando `mode === 'cpu'`.
- **Auditoría lateral (habilidades):** revisados managers/constructores de black/red/purple/brown/gray/dark_green/blue/entaku/yellow + white random; todos habilitan por `skinP1/skinP2` en local o se habilitan explícitamente en `Game.create()` (Tezuka/ice). No se encontró otra activación manual con gating por lado; triggers pasivos (hit/serve/update) usan el `player`/owner calculado y son simétricos. Touch de Rai (`onRaiTap` -> `triggerRaiTeleport(player)`) ya era side-agnóstico.
- **Verificación:** `pnpm run build-nolog` OK.

## SC-01 + Cloudflare Worker: Wrangler pinned + deploy script (2026-12-09)

- `wrangler@4.172.1` devDependency; `pnpm-lock.yaml`; `deploy:cf` `npx`→`pnpm exec` + `--project-name pong-4lf`; añade `deploy:worker` alternativo para `proxy/cloudflare-worker/wrangler.toml`.
- Wrangler verified `4.172.1`, `engines.node >=22.12.0`; repo GitHub Pages Node20 unchanged. pnpm `10.31.0`. No `npx wrangler`.
- `pnpm audit`, `pnpm audit signatures`, `pnpm install --frozen-lockfile`, `pnpm exec tsc`, build, proxy/PENT tests. `wrangler deploy --dry-run` bundles `worker.mjs` + bindings, no actual deploy.
- **Cloudflare no conectado:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, project, `routes` / public hostname no configurados; `CLOUDFLARE_API_TOKEN=not set`, `CLOUDFLARE_ACCOUNT_ID=not set`. No secrets. No Playwright.
- PENT-02 + PENT-03 still pending actual Cloudflare + response header + iframe verification. SC-01 repo-side ready.

## PENT-05: `clampVolume(NaN)` (2026-12-09)

- `clampVolume`: `if (Number.isNaN(value)) return 0;`; `NaN→0`, `Infinity→100`, `-Infinity→0`, `Math.round`, clamp `0..100`; ordinary values unchanged.
- `setMusicVolume(NaN)`, `setSfxVolume(NaN)` verificados Vite SSR: memoria + JSON `0`, no `NaN`, no `null`. `loadAudioSettings`, `saveAudioSettings`, `applyMusicVolume`, `playMusic`, `playSfx`, `NavigationController`, `VOLUME_STEP` revisados.
- `tests/clamp-volume-pent05.test.js`, Node `node --test`, **4 tests**; cubre `NaN`, `Infinity`, `-Infinity`, `0`, `100`, `50`, `50.4`, `50.5`, `-1`, `101`, `-50.4`, JSON `null`. No Playwright.
- `README`, `docs/PENTEST_REPORT`, PENT-05 marcado corregido. No explotación remota. SC-01 no aplicado.

## PENT-04: query strings Content-Type regression (2026-12-09)

- PENT-01 hardening `_capture-server.js` ya usa `URL.pathname`, query separada, `filePath` final, recalc `ext`, `Content-Type`, `Content-Length`, SPA fallback correcto.
- Nueva `tests/capture-server-pent04.test.js`, Node `node --test`, **14 tests**; no Playwright.
- Cubre `/`, `/?x=1`, `/?touch`, `/index.html?x`, `/index.html?x=1`, `/index.html?touch`, `/styles/base.css?x=1`, `/styles/base.css?x=1...`, `/nonexistent`, `/nonexistent?x=1`, `/nonexistent.css`, `/nonexistent.css?x=1`, `/assets/logo.png?x=1`, HTML/CSS/PNG Content-Type, `Content-Length`, fallback.
- PENT-04 marcado corregido. **No producción.**

## PENT-03: proxy headers hardening (2026-12-09)

- `proxy/cloudflare-worker` añade `X-Content-Type-Options: nosniff`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy: no-referrer`.
- Incluye PENT-02 `X-Frame-Options`, `frame-ancestors`. No `X-XSS-Protection`, `COEP`, `CORP`, `HSTS includeSubDomains`. No desactivar `fullscreen`, `autoplay`, `gamepad`, wake lock.
- `nosniff` requiere Content-Type correcto; verificar audio/fonts/JS/CSS/images/woff2; `fullscreen`, `screen.orientation`, `audio`, `gamepad`. COOP `same-origin`.
- `public/_headers` ya tiene protecciones; efectivo Cloudflare Pages, no GitHub Pages.
- Verificación repo **10 tests Node**, `node --check`, `tsc`, build. Playwright no ejecutado; proxy no desplegado; PENT-03 pendiente verificar headers reales + regresión. **No PENT-03 production.**

## PENT-02: proxy reverse proxy patch preparado (2026-12-09)

- `proxy/cloudflare-worker/worker.mjs`: Cloudflare Worker reverse proxy GitHub Pages + `X-Frame-Options: DENY` + `Content-Security-Policy: frame-ancestors 'none'`; preserva CSP existente (`append`); `X-Frame-Options` reemplazado; query/method/body; `ORIGIN_URL`, `ORIGIN_BASE_PATH`; `ORIGIN_URL=https://dherrera-software.github.io`, `ORIGIN_BASE_PATH=/Pong`.
- `wrangler.toml`, `README`, `worker.test.mjs`. **Patch opcional no aplicado a producción GitHub Pages.**
- Verificación `node --check`, **9 tests Node**, `tsc`, build; no Playwright; no Cloudflare deploy; PENT-02 pendiente hasta verificar response headers + iframe en proxy real.
- No JS frame-busting. No PENT-03.

## PENT-01: hardening `tests/_capture-server.js` (2026-12-09)

- Reemplaza `decodeURI`, `fs.exists`, `path.join`, `createReadStream` sin recuperación por `URL`, `decodeURIComponent`, `realpath`, `path.resolve`, `stat.isFile`, containment `root + sep`, `try/catch`, stream `error`, `400/403/404/500`, query separada, `Content-Type`, `Content-Length`, `nosniff`, SPA fallback correcto y `mimeMap` `.woff2`.
- `server` permanece vivo ante URL malformada, `URIError`, `EISDIR`, `EACCES`, `ENOENT`, stream/filesystem, directorios y requests inválidas; no `process.exit` por request.
- Rechaza `..`, `\`, NUL, rutas Windows, escape; valida `realpath` destino real / symlinks; rechaza symlinks hacia fuera; no fallback para prohibidos.
- `Content-Type` desde `filePath` final; query `?x`, `/`, `/index.html`, `/styles/base.css`, `/nonexistent`, `/nonexistent.css`; `GET` / `HEAD`.
- Soporta `.woff`, `.woff2`, `.json`, `.wasm`, `.webp`, `.avif`, `.mp3`, `.wav`, `.mjs`, `.otf`, `.ttf`, etc.
- Verificación: `node --check`, `pnpm exec tsc --noEmit`, `pnpm build-nolog`, test Node custom + vivo; **Playwright no ejecutado**.
- `docs/PENTEST_REPORT.md` PENT-01 marcado corregido. **No producción.**

## Controles táctiles móvil: reducir flechas in-game (2026-12-09)

- **Tamaño:** `.touch-zone .touch-arrow-btn` aplica `scale: 0.75`, dejando las flechas arriba/abajo de paleta al **3/4** del tamaño actual. Un botón `W × H` renderiza `0.75W × 0.75H`; el icono SVG interior escala proporcionalmente. El D-pad de elección de paleta, navegación y controles de escritorio no cambian.
- **1 Player:** no hay override especial. `.touch-zone--selector` (right zone en `mode === 'cpu'`) hereda `scale: 0.75`; los botones derechos (`#game-btn-p2-up` / `#game-btn-p2-down`) tienen el mismo tamaño que los demás.
- **Ejemplo medido:** móvil 1P `844×390`, escala `1`, P1 arriba/abajo pasan de ~`134.0 × 141.3 px` a ~`100.5 × 106.0 px`.
- **Archivo:** `public/styles/touch-game.css`.
- **Verificación:** typecheck; build. No se ejecuta Playwright para esta rectificación por indicación del usuario.

## Fix World of Ice blanca: no generar cristales antes de shatter (2026-12-08)

- **Síntoma:** con paleta blanca, al tocar paleta rival los cristales se generaban y rompían en el mismo evento.
- **Causa:** `ensureCrystalsOnRivalHit()` se ejecutaba antes de `AbilityController.onRivalPaddleHit()`. La paleta blanca puede escoger otra habilidad; `applyWhitePaddleAbility()` con `before === 'world_of_ice' && ability !== 'world_of_ice'` llama `deactivateWhiteIce()`, que `shatterAllWithoutRespawn()` + `setEnabled(false)` (o devuelve hielo a celeste). Los cristales recién insertados podían ser rotos inmediatamente.
- **Cambio:** `BallPhysics.handlePaddleHit()` llama `ensureCrystalsOnRivalHit()` **después** de `onRivalPaddleHit()`, con `s.ball.x` ya ajustada al salir de paleta. Reevalúa `iceAbilities.isEnabled`, `getCyanIcePlayer`, `getWhiteHiddenIcePlayer`, `s.icePlayer`, `iceOwner` y `crystalCount` contra el estado resultante. Si World of Ice blanca acaba de terminar y no hay celeste, no se genera nada; si `world_of_ice` sigue/se aplica o hay celeste, `ensureCrystals` rellena solo faltantes.
- **No cambian:** paleta celeste, condición rival + mitad del campo, conteo `6`/`4`, tamaño `20`, `ensureCrystals`, distancias mínimas, reset/shatter/respawn ni scheduling.
- **Verificación:** typecheck ✅; build de producción ✅; pruebas puras de condiciones + orden `onRivalPaddleHit → ensureCrystalsOnRivalHit` ✅; **Playwright no ejecutado**.

## Paleta azul: Yips reordenado 0s / 20s / 40s (2026-12-08)

- **Orden Yips (tiempo de partido):**
  - `YIPS_BLINK_AFTER_MS = 0`; `YIPS_BLINK_DURATION_MS = 700`. Cada golpe de paleta azul dispara parpadeo tipo ojo; animación real total `half + hold + half`, con `hold = 40`, `half = max(0, (700 - 40) / 2) = 330`, `Sine.In`, `yoyo`, reset al completar. `YIPS_BLINK_AFTER_MS=0` no dispara nada por sí solo; requiere golpe azul.
  - `YIPS_SILENCE_AFTER_MS = 20000`; `setAudioSuppressed(true)`, música/SFX temporales sin tocar ajustes guardados.
  - `YIPS_INVERT_AFTER_MS = 40000`; inversión de controles del rival.
  - No hay umbral activo a 10 s. **Semigod no cambia.**
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/blue-controller.ts`, `src/game/scenes/game/ball-physics.ts`, `README.md`.
- **Verificación:** typecheck ✅; build de producción ✅; **Playwright no ejecutado**.

## World of Ice: diámetro 20, celeste 6 y generación progresiva (2026-12-08)

- **Tamaño:** `ABILITIES.ICE.CRYSTAL_RADIUS` `15 → 10`; diámetro de colisión `30 → 20`. `BALL_RADIUS + CRYSTAL_RADIUS` pasa de `25` a `20` para contacto. `CRYSTAL_TEX_SIZE=72` no cambia; `sprite.scale` aplica `CRYSTAL_RENDER_SCALES[variant]`. Por variante, `scale = min(20 / anchoOriginal, 20 / altoOriginal)`, usando bounds originales medidos, para que el lado mayor renderizado quepa en diámetro `20` sin deformar proporciones; pulse `0.98…1.04`.
- **Celeste:** `ABILITIES.ICE.CRYSTAL_COUNT` `7 → 6`. `CRYSTAL_COUNT_WHITE` permanece `4`. `CRYSTAL_VARIANTS=7` permanece como variantes visuales pre-renderizadas, no cantidad activa. Pool render pre-cargado pasa de 7 a 6 sprites.
- **Generación:** se elimina `ensureCrystals` al iniciar punto, activar World of Ice, World of Ice blanca y reset de ronda. En cada `handlePaddleHit`, si `iceAbilities.isEnabled`, hay `iceOwner`, **el jugador no es dueño** y la pelota está pasada la mitad (`x >= 400` P1 dueño; `x <= 400` P2 dueño), `ensureCrystalsOnRivalHit()` llama `ensureCrystals()`.
- **Solo faltantes:** `ensureCrystals` conserva `crystals` existentes y añade únicamente hasta completar `crystalCount`. No resetea posiciones. Cuenta celeste `6`; blanca `4`. `resetRound` conserva `crystals`, pero limpia transitorios; `resetStates`, `setEnabled(false)`, shatter sin respawn y demás limpieza explícita siguen vaciando.
- **Distancias:** `CRYSTAL_MIN_DIST_BETWEEN`, `CRYSTAL_MIN_DIST_BALL`, `CRYSTAL_MIN_DIST_PADDLES`, `CRYSTAL_MIN_DIST_WALLS`, `CRYSTAL_ZONE_*`, `CRYSTAL_MIN_DIST_*` no cambian. El mismo `ensureCrystals` sigue validando todas las distancias; no hay relajación nueva.
- **Regeneración existente:** `shatterAllAndScheduleRespawn`, `respawnTimerMs`, `shatterSingleWithoutRespawn`, `shatterAllWithoutRespawn`, respawn tras 2 s y `ice-ownership` no cambian.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/logic/ice-abilities.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/match-controller.ts`, `src/game/scenes/game/ability-controller.ts`, `src/game/effects/world-of-ice.ts`, `README.md`.
- **Verificación:** typecheck ✅; build de producción ✅; pruebas puras de condiciones/objetivo de generación ✅; **Playwright no ejecutado**.

## Paleta naranja: Hadoukyū ángulo + rival ralentizado + devolución 50% (2026-12-08)

- **Ángulo:** `ABILITIES.ORANGE.HADOUKYU_ANGLE_BOOST = Math.PI / 18`; en cada golpe de paleta naranja, `hadoukyuAngleOffset = PhaserMath.FloatBetween(-Math.PI / 18, Math.PI / 18)`, por lo que varía entre **-10° y +10°**; `angle = baseAngle + hadoukyuAngleOffset`. `baseAngle`, speed boost Hadoukyū (`1.08 * centerFactor`, máx. +108 %) y dirección horizontal no cambian. *(Ajuste posterior: offset fijo +10° convertido en variación ±10°.)*
- **Rival ralentizado al devolver:** `ABILITIES.ORANGE.HADOUKYU_RIVAL_PADDLE_SLOWDOWN = 0.25`. `getHadoukyuPaddleSpeedMultiplier(player)` devuelve `0.75` para la paleta rival mientras `hadoukyuShotActive`; `InputController` lo multiplica en velocidad P1/P2. No afecta a la paleta naranja ni es permanente.
- **Devolución:** `hadoukyuShotActive` rastrea el tiro independientemente de si `hadoukyuBoostPct = 0` en bordes. Si el rival devuelve, `hitSpeed = max(BALL_BASE_SPEED * 0.6, hadoukyuLaunchedSpeed * 0.5)`; **50 %** de velocidad lanzada con piso actual `300`. No acumula si la paleta naranja vuelve a golpear.
- **Limpieza:** rival devuelve, paleta naranja rehace golpe, `stopBall`, `serveBall`, reset de punto/match.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/input-controller.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/Game.ts`.
- **Verificación:** typecheck ✅; build de producción ✅; **Playwright no ejecutado** por indicación del usuario.

## Paleta rosa: Temporal Difference Hell +30%, Tightrope +50% y Wonder Castle +30% (2026-12-08)

- **Temporal Difference Hell:** `TEMPORAL_DIFFERENCE_HELL_SPEED_MULTIPLIER` pasa de `1.0` implícito a `1.30`; la velocidad de salida recibe +30 %. Ángulos `HELL_LAUNCH_ANGLE`/`HELL_END_ANGLE`, `CURVE_RATE`, condiciones y cancelaciones no cambian.
- **Tightrope Walking:** `WALK_SPEED` permanece en `300` px/s; `resumeSpeed` recibe `TIGHTROPE_OUTPUT_SPEED_MULTIPLIER = 1.50`, aplicando +50 % a la velocidad de entrada para la salida. `WALK_DURATION_MS`, `ZONE_HALF_WIDTH`, `ZONE_CENTER_X`, ángulos de salida y `CURVE_RATE` base no cambian; la `curveRate` efectiva de Tightrope se multiplica por `1.50` para que la curva se aplane al ritmo de la velocidad sin truncarse prematuramente. *(Ajuste tras observar paseo/centrado excesivo: se revierte el +50 % del paseo; se conserva el +50 % de salida.)*
- **Wonder Castle:** multiplicador de velocidad pasiva de paleta pasa de `1.2` a `1.3`; la velocidad pasiva sube de +20 % a +30 % para P1 y P2. Condiciones de activación no cambian.
- **Archivos:** `src/game/scenes/game/pink-trajectory.ts`, `src/game/scenes/game/input-controller.ts`.
- **Verificación:** typecheck ✅; build de producción ✅; **Playwright no ejecutado** por indicación del usuario.

## Paleta dorada: Entaku Shot +500%, activación anticipada y Star Bible +30% (2026-12-08)

- **Entaku Shot:** `ENTAKU_SPEED_BOOST` pasa de `0` a `5.0`; `forwardSpeed` incluye un +500 % de velocidad, sujeto a `ENTAKU_MAX_FORWARD_SPEED`. `ENTAKU_MAX_VELOCITY`, trayectoria, estela y condiciones de finalización no cambian. *(Ajuste posterior: valor actualizado de `2.0` a `5.0`.)*
- **Tope de velocidad:** `ENTAKU_MAX_FORWARD_SPEED` pasa de `480` a `960`, permitiendo `forwardSpeed` hasta el doble; `ENTAKU_MAX_VELOCITY` permanece en `1600`. Primera prueba sin otros cambios.
- **Forma de curva:** `ENTAKU_LOOP_STRENGTH` pasa de `2.0` a `1.5`, reduciendo amplitud/profundidad y cadencia sin modificar `ENTAKU_SPEED_BOOST`, `ENTAKU_MAX_FORWARD_SPEED`, `ENTAKU_LOOP_RADIUS`, activación ni límites de velocidad.
- **Activación anticipada:** `ENTAKU_ACTIVATION_X_P1` pasa de `GAME_WIDTH / 2` (`400`) a `300`. `ENTAKU_ACTIVATION_X_P2` pasa de `GAME_WIDTH / 2` (`400`) a `500`, simétrico para P2; ambos lados se activan 100 px antes de la mitad. Sigue requiriendo pared superior/inferior y un golpe previo de la paleta dorada que no sea saque.
- **Star Bible:** `PADDLE_SPEED_BOOST_STAR_BIBLE` pasa de `0.20` a `0.30`; la velocidad pasiva de paleta sube de +20 % a +30 %. `SHOT_SPEED_BOOST_STAR_BIBLE` permanece en `0.30`.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/entaku-controller.ts`.
- **Verificación:** typecheck ✅; build de producción ✅; **Playwright no ejecutado** por indicación del usuario.

## Paleta marron: Tsubame Gaeshi +20% y rebotes previos (2026-12-08)

- **Tsubame Gaeshi:** al confirmar la pared pasada la mitad, la salida horizontal recibe un buff de velocidad del **20%** (`ABILITIES.BROWN.TSUBAME_SPEED_BOOST = 0.20`); se sigue cancelando el rebote vertical y no se registra un rebote adicional por Tsubame.
- **Activación:** `willHitWallAfterCenter()` revisa rebotes sucesivos superior/inferior antes de salir por los lados. Un rebote anterior a la mitad ya no cancela la habilidad; Tsubame permanece pendiente si alguna pared posterior ocurre con la X pasada la mitad del campo. `applyTsubameWallSlide()` no cancela en una pared anterior.
- **Condición conservada:** la pared debe contactarse habiendo pasado la línea central en dirección del golpe; la exclusión mutua con otras habilidades marrones y las condiciones de Hakugei no cambian.
- **Archivos:** `src/game/config/abilities.ts`, `src/game/scenes/game/brown-controller.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/logic/brown-abilities.ts`.
- **Verificación:** `node node_modules\typescript\bin\tsc --noEmit` ✅; build de producción ✅; pruebas aisladas de predicción/velocidad ✅; Playwright **9/9** con `--workers=1` ✅.

## Seguridad: pentesting y endurecimiento (2026-12-07)

- **Auditoría** (revisión de código, `pnpm audit` y pruebas HTTP reales contra `https://dherrera-software.github.io/Pong/`): **sin vulnerabilidades críticas ni altas**. Informe completo en `docs/security-audit.md`.
- **Dependencias:** Terser `5.51.2 → 5.51.3` (CVE-2026-140012; no explotable aquí porque no se usan sourcemaps).
- **Fuente autoalojada:** `Press Start 2P` en `public/fonts/*.woff2` con `public/styles/fonts.css`; se eliminaron los `<link>` de Google Fonts. Cero peticiones a orígenes externos en runtime.
- **CSP:** política estricta por `<meta http-equiv="Content-Security-Policy">` en `index.html` + `<meta name="referrer" content="no-referrer">`.
- **Cabeceras:** `public/_headers` (CSP con `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, `COOP`) para Cloudflare Pages; GitHub Pages no permite cabeceras y lo ignora.
- **Telemetría:** eliminado `log.js`; `dev`/`build` ya no contactan `gryzor.co` (`dev-nolog`/`build-nolog` se conservan como alias).
- **CI:** acciones fijadas por SHA, `persist-credentials: false` en checkout y permisos por job (`contents: read`; `pages: write` e `id-token: write` solo en `deploy`).
- **Tests:** nuevo `tests/security-csp.spec.ts` (sin violaciones de CSP, fuente local, cero peticiones externas en menú y partida). Se actualizaron `tezuka-zone`, `capture-mobile-orientation` y `match-modes` (flujo 1P con modo de juego y polling robusto en vez de `waitForEvent` bajo paralelismo).
- **Verificación:** `tsc --noEmit` ✅ · `pnpm build-nolog` ✅ · suite Playwright **9/9** ✅.

## Paleta blanca: Rai y World of Ice reducido (2026-12-07)

- La paleta blanca incorpora **Rai** (teletransporte + tiro potenciado) con un límite de **4 usos por partido**; cada uso cancela la habilidad aleatoria activa hasta el siguiente sorteo.
- El **World of Ice** de la paleta blanca usa **4 cristales** (la celeste mantiene 7).
- El controlador visual de Rai pasa a ser compartido por ambas paletas (`rai-controller.ts`).
- Archivos principales: `src/game/logic/random-white-paddle.ts`, `src/game/scenes/game/rai-controller.ts`, `src/game/scenes/Game.ts` y los controladores de partida implicados.
- Tests: `tests/white-rai.spec.ts` y `tests/white-ice-crystals.spec.ts`.
- Verificación: typecheck, build de producción y suite Playwright en verde.

## Rediseño del menú de selección de paletas 2P (2026-12-07)

- **Estructura visual completa (`CHOOSE YOUR PADDLE`):**
  - Título superior en verde lima (`#c8ff00`) ocultando temporalmente el logo `PONG`, el subtítulo, el copyright y los actores decorativos de fondo mientras `menuState === 'paddleSelect'`.
  - **Tarjetas P1 y P2 lado a lado:** borde cian (`#35d7ff`) para P1 y rosa (`#ff6fb1`) para P2, badge de jugador (`P1`/`P2`), badge dinámico de estado (`SELECTING` con contorno / `READY` en lima sólido `#c8ff00`), vista previa grande de la paleta con bandas horizontales retro, etiqueta `COLOR` + nombre de skin, y controles coloreados (`W/S MOVE · SPACE READY` y `UP/DOWN MOVE · ENTER READY`).
  - **Roster 2×7 alineado:** 14 slots con nombres actualizados (`WHITE, BRONZE, YELLOW, SILVER, CYAN, PINK, EMERALD / RED, BLACK, VIOLET, GOLD, ORANGE, FOREST, COBALT`), vista previa retro por slot (incluyendo borde visible en `BLACK`), resaltado por jugador y badges flotantes `P1`/`P2` en el borde superior (con desplazamiento lateral si ambos apuntan al mismo slot).
  - **Pie y acción:** mensaje automático inferior (`MATCH STARTS AUTOMATICALLY WHEN BOTH ARE READY`, conflicto si eligen la misma paleta, o inicio al confirmar ambos) y botón interactivo `BACK (ESC)` en lima sólido.
- **Archivos:** `src/game/scenes/mainMenu/menuState.ts`, `src/game/scenes/mainMenu/PaddleSelectView.ts`, `src/game/scenes/mainMenu/PaddleSelectController.ts`, `src/game/scenes/mainMenu/MenuView.ts`, `src/game/scenes/mainMenu/MenuDecorations.ts`, `src/game/scenes/mainMenu/NavigationController.ts`, `src/game/scenes/MainMenu.ts`.
- **Créditos (ajuste parte superior):** `MenuView.buildCreditsMenu()` conserva la parte inferior original (`PONG © 2026`, `Version 1.0.0`, `PRESS ESC / ENTER TO RETURN` + copyright del footer) y amplía la superior con `CREDITS` (`24px`, `#c8ff00`) seguido de bloques más grandes (`10px`/`15px`/`13px`) para `DESIGN, PROGRAMMING & ART / DIEGO HERRERA`, `BUILT WITH / PHASER 4 · TYPESCRIPT · VITE` y `FONT / PRESS START 2P (SIL OFL)`.
- **Submenús de juego y dificultad sin recuadro:** eliminados los paneles redondeados (`addPanel`) alrededor de `SELECT GAME MODE` y `SELECT DIFFICULTY` en `MenuView.ts`.
- **Botones táctiles en menús móviles uniformes (`--nav-btn-size`):** en `touch-orientation.css`, `touch-nav.css`, `touch-game.css` y `responsive.css`, el D-Pad de 3 columnas ocupa todo el ancho útil de `--black-zone-w` (`clamp(32px, calc((var(--black-zone-w) - 14px) / 3), 22dvh)` en móvil y `clamp(54px, ..., 72px)` en tablet); los contenedores (`.touch-nav-dpad`, `.touch-nav-actions`, `.touch-paddle-p1-controls`, `.touch-paddle-p2-controls`) se centran simétricamente dentro de `width: var(--black-zone-w)` con `justify-content: center`, el botón `READY` queda fijado al tamaño exacto `--pad-btn` sin ensancharse y `.touch-paddle-back-btn` iguala posición/tamaño/borde con `.fullscreen-btn-mobile`.
- **Pausa y flechas verticales in-game (móvil):** `.pause-btn-mobile` iguala el tamaño (`var(--nav-btn-size)`), grosor y proporciones de `.fullscreen-btn-mobile`; las flechas verticales (`.touch-zone .touch-arrow-btn`) pasan a `flex: 1 1 0` con mayor altura (`84px–150px` en móvil, `110px–185px` en tablet) y reserva superior debajo de los botones de esquina.
- **Verificación:** `pnpm exec tsc --noEmit` ✅, `pnpm run build-nolog` ✅.

## Paleta azul: Semigod + Yips (2026-12-06)

- **Semigod:** igual que Star Bible (+20% velocidad paleta, +30% velocidad tiro).
- **Yips (por tiempo de partido):**
  - **10s:** invierte controles del rival.
  - **20s:** cada vez que la paleta azul golpea la pelota, parpadeo tipo ojo (pantalla se cierra/abre con párpados negros).
  - **30s:** se apaga música y SFX por completo (silencio temporal, sin tocar ajustes guardados).
- **Atajo 1P:** `L`.
- **Archivos:** `src/game/logic/blue-abilities.ts`, `src/game/scenes/game/blue-controller.ts`, `src/game/config/abilities.ts`, `src/game/audio/sound.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/game/ability-controller.ts`, `src/game/scenes/game/input-controller.ts`, `src/game/scenes/game/ball-physics.ts`.
- **Verificación:** `npx tsc --noEmit` ✅.

## Paleta verde oscuro: Clone Technique + Teni Muhō No Kiwami (2026-12-06)

- **Teni Muhō No Kiwami (Pinnacle of Perfection):** misma función que Star Bible.
  - +20% velocidad pasiva de paleta (`DARK_GREEN.PADDLE_SPEED_BOOST`).
  - +30% velocidad en tiros (`DARK_GREEN.SHOT_SPEED_BOOST`).
- **Clone Technique:** cada vez que el oponente golpea la pelota, aparece un clon de la paleta verde oscuro en una posición aleatoria del lado del campo del dueño (máx. 3).
  - El clon desaparece si **golpea la pelota** o si la **paleta original devuelve**.
  - Colisión manual con la bola; el clon devuelve la bola hacia el rival y desaparece.
- **Archivos:** `src/game/logic/dark-green-abilities.ts`, `src/game/scenes/game/dark-green-controller.ts`, `src/game/config/abilities.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/game/scene-api.ts`, `src/game/scenes/game/ability-controller.ts`, `src/game/scenes/game/input-controller.ts`, `src/game/scenes/game/ball-physics.ts`, `src/game/scenes/game/match-controller.ts`.
- **Verificación:** `npx tsc --noEmit` ✅.

## Paleta negra: Fu, Ka y Rai (2026-12-06)

### Nueva habilidad de la paleta `black` (ya existía como skin plana)
Se le agregan tres habilidades inspiradas en "Fu, Ka, Rai":

- **Fu (saque):** el saque de la paleta negra sale con **+30% de velocidad** (`FU_SERVE_SPEED_BOOST = 0.30`). Aplicado en `BallPhysics.serveBall()` detectando quién sirve y si el skin es `black`.
- **Ka (tiro):** los tiros normales (no saque) de la negra tienen **+20% de velocidad** (`KA_SHOT_SPEED_BOOST = 0.20`) y **debilitan al rival** durante 3000 ms (`KA_WEAKEN_DURATION_MS`), reduciendo la potencia de sus efectos (tiro y velocidad de paleta) un **15%** (`KA_WEAKEN_POWER_REDUCTION = 0.15`). El debilitamiento se marca en `handlePaddleHit` y se aplica como multiplicador en `InputController` (velocidad de paleta) y `BallPhysics` (velocidad de tiro).
- **Rai (teletransporte):** doble toque rápido de **arriba/abajo** (`W/S` o `↑/↓`, ventana de 400 ms) teletransporta la(s) paleta(s) negra(s) al **reflejo vertical respecto al centro del campo** (`nuevoY = GAME_HEIGHT - yActual`). Genera efecto visual de **rayo** y sacudida de cámara. **Límite: 3 usos por partido** (`RAI_MAX_USES`). Tras teletransportarse, el **siguiente golpe de la paleta negra** queda armado como **Rai Shot**: +300% velocidad (`RAI_SHOT_SPEED_BOOST`), trayectoria en zigzag eléctrico mucho más marcada y estela de rayos sobre la pelota. Si la **paleta contraria** toca la pelota antes que la negra, se anula la parte armada. Al devolver el Rai Shot, la velocidad vuelve reducida (base actual mantenida). Atajo selector 1P: **`G`**.

### Archivos nuevos
- `src/game/logic/black-abilities.ts`: estado puro (habilitación, dueño, debilitamiento Ka, detección de doble toque Rai).
- `src/game/scenes/game/black-controller.ts`: efecto visual de rayo y teletransporte horizontal de paleta(s).

### Archivos modificados
- `src/game/config/abilities.ts`: agregado bloque `BLACK` con constantes de Fu/Ka/Rai.
- `src/game/scenes/Game.ts`: instancia `blackAbilities` y `black`; listeners teclado LEFT/RIGHT (Rai) y `G` (selector 1P); `update()`, `clearEffects()`, `destroy()`.
- `src/game/scenes/game/ball-physics.ts`: Fu en saque; Ka en `handlePaddleHit` (+20% velocidad + marcar debilitamiento al rival).
- `src/game/scenes/game/input-controller.ts`: multiplicador de debilitamiento Ka en velocidad de paleta.
- `src/game/scenes/game/match-controller.ts`: reset de round y `onPointScored` para la negra.
- `src/game/scenes/game/scene-api.ts`: agregados `blackAbilities` y `black` a la interfaz `GameScene`.
- `src/game/scenes/game/ability-controller.ts`: `black` en ciclo/selección 1P y limpieza en `clearAllP1Abilities()`; atajo `G`.
- `DEV_LOG.md`: esta entrada.

### Verificación
- `npx tsc --noEmit` ✅.

## Habu (paleta morada): sin activación en saque y animación por lado (2026-12-05)

### Problema
- El Habu se armaba también en el golpe de saque (`serveInFlight`), haciendo que el saque morado disparara el bucle como si fuera un tiro normal.
- En modo 2 jugadores la paleta morada no se habilitaba en `Game.init` (solo se habilitaba al seleccionarla por el selector de 1P), por lo que el Habu/Shukuchiho/Big Bang no funcionaban para el jugador morado en 2P.
- La animación del bucle usaba siempre la misma orientación relativa, lo que hacía que se leyera igual en ambos lados.

### Cambios
- `src/game/scenes/game/ball-physics.ts`: `habuAllowed` ahora exige `!isServeHit` además del impacto centrado (`< 0.8`). Big Bang sigue siendo exclusivo de saque.
- `src/game/logic/purple-abilities.ts`: constructor `(mode, skinP1, skinP2)` que auto-habilita la paleta morada en modo local (misma convención que la amarilla).
- `src/game/scenes/Game.ts`: pasa `mode/paddleSkinP1/paddleSkinP2` a `PurpleAbilitiesManager`.
- `src/game/scenes/game/purple-controller.ts`: el signo de la perpendicular del bucle depende del lado (`dirX >= 0 ? 1 : -1`), dando dos animaciones distintas según la dirección del disparo.
- **Rediseño Ohabu (2026-12-06):** se reemplazan los bucles circulares del Habu por un látigo serpenteante amplio en zigzag con picos agudos (`HABU_SWEEP_DURATION_MS = 220`, `HABU_SWEEP_SPEED = 780`, `HABU_MAX_FORWARD_SPEED = 500`), cinta amarilla luminosa (`BlendModes.ADD`) y destellos estelares en cada vértice (`HABU_FLASH_DURATION_MS = 420`). Verificado en Playwright + Chrome (`habu-whip.png`, 0 errores) ✅. Entaku Shot (`gold`) conserva los bucles redondos tras rebote en pared.

### Verificación
- `npx tsc --noEmit` ✅.

### Ajuste posterior (2026-12-05)
- **Sin buff de velocidad del Habu:** `HABU_SPEED_BOOST` pasa a `0` (la velocidad media hacia adelante usa la velocidad base del golpe, con tope `HABU_MAX_FORWARD_SPEED`).
- **Big Bang boost en pared:** se agrega `BIG_BANG_WALL_SPEED_BOOST = 0.30` y `applyBigBangWallBounce()` en `ball-physics.ts`; el Big Bang gana velocidad al rebotar en pared durante su vuelo de saque.
- **Dirección vertical del Habu:** el signo del lazo combina lado (`dirX`) y vertical (`dirY`) para que el primer bucle acompañe la inclinación del disparo (hacia abajo si sale hacia abajo, hacia arriba si sale hacia arriba).
- **Morada/roja en 2 jugadores:** `RedAbilitiesManager` y `PurpleAbilitiesManager` reciben `(mode, skinP1, skinP2)` y se auto-habilitan en local cuando el skin correspondiente es morado/rojo (mismo patrón que amarilla). `Game.ts` pasa los datos a ambos.

## Skins visuales nuevas (2026-12-05)

- Se agregaron skins sin habilidad: `gray`, `black`, `blue`, `gold`, `brown`, `dark_green` (nombres UI en inglés). *(Posteriormente `brown` y `gray` recibieron habilidades; ver entradas de paleta marrón y gris.)*
- Actualizados: `src/game/types.ts`, `src/game/config/abilities.ts` (`CPU_PADDLE_CHOICES/LABELS`), `src/game/scenes/mainMenu/menuState.ts`, `src/game/scenes/mainMenu/PaddleSelectView.ts` (colores), `src/game/effects/paddle-aura.ts` (auras), `src/game/scenes/game/ability-controller.ts` (ciclo/selección 1P), `public/styles/touch-game.css` (colores selector táctil; también se completaron purple/red/orange que faltaban).
- Disponibles en 1P (selector/ciclo) y 2P (roster de selección). Orden final del roster: `white, brown, yellow, gray, cyan, pink, green, red, black, purple, gold, orange, dark_green, blue`.
- Nota: `orange` ya tenía habilidad en código (`hadoukyu` en `ball-physics.ts`); las nuevas skins agregadas sí quedan sin habilidad por ahora.
- Ajuste: boost máximo de `hadoukyu` (naranja) cambiado de `100%` a `108%` en el centro (`ball-physics.ts`, guiño anime).

## Selector móvil D-Pad + Habu con bucles dorados (2026-12-04)

### Selector de paletas en móvil
- **D-Pad 3×3 en los laterales:** los controles de P1/P2 pasan de una columna vertical con la fila `izquierda / READY / derecha` desbordada a una cuadrícula compacta `▲ / ◀ READY ▶ / ▼`. El botón `READY` ocupa el centro.
- **Sin estilos inline:** se eliminó `style="display:flex..."` de `.touch-paddle-middle-row` en `index.html`; ahora `display: contents` deja que sus botones entren en la cuadrícula.
- **Sin tapar el roster:** botones de `clamp(34px, 11vh, 52px)`, anclados a los laterales y centrados verticalmente. Verificado en `844×390`: P1 termina en x≈143 y el primer slot del roster empieza en x≈293; P2 simétrico. Las flechas izquierda/derecha ya no se recortan y la segunda fila del roster queda visible.
- **Desktop:** `.touch-paddle-select-overlay` añadido a las reglas que ocultan controles táctiles.

### Habu (paleta morada)
- **Trayectoria de bucles reales:** se sustituye la oscilación sinusoidal por una **cicloide prolata**. La componente longitudinal llega a invertirse y genera lazos; la perpendicular dibuja el bucle. Parámetros en `ABILITIES.PURPLE`: `HABU_LOOP_RADIUS = 62`, `HABU_LOOP_STRENGTH = 2.0`, `HABU_MAX_FORWARD_SPEED = 480`, `HABU_MAX_VELOCITY = 1600`.
- **Estela dorada persistente:** `PurpleController` dibuja un `Graphics` con dos pasadas (halo ancho + núcleo brillante) y un halo alrededor de la bola, con degradado hacia la cabeza. Colores `0xffc23d` / `0xfff3b0`, hasta 120 puntos.
- **Velocidad máxima temporal:** al activarse el Habu se sube `body.setMaxVelocity` a `HABU_MAX_VELOCITY`; al terminar se restaura a `BALL_MAX_SPEED * 1.2`.
- **Fin del Habu en pared:** `cancelHabuOnWall()` refleja la dirección base del golpe y normaliza la velocidad, evitando que la bola quede rebotando en vertical o salga del campo.
- **Bola que “desaparecía”:** causa raíz corregida. El estado morado no se reiniciaba al anotar; un Habu activo se heredaba en el saque siguiente. Ahora `MatchController` llama a `purpleAbilities.resetRound()` en `startCountdown` y `purpleAbilities.onPointScored()` en `scorePoint`, y `updateHabu` cancela cualquier Habu durante `serveInFlight`.

### Verificación
- `npx tsc --noEmit` ✅.
- Captura móvil `844×390`: D-Pads laterales sin solapar roster; ambas filas visibles; `READY` legible ✅.
- Probe Playwright de Habu: activación al cruzar el centro, 2 bucles dorados visibles, fin en pared/paleta, `maxVelocity` restaurado y saque posterior limpio y visible ✅.

## Selector táctil de paletas en 1 Player (solo móvil) (2026-12-04)

### Cambios
- **Flechas derechas en móvil (`mode === 'cpu'`):** En lugar de controlar al jugador 2 (controlado por la CPU), los botones derechos (`#game-btn-p2-up` y `#game-btn-p2-down`) funcionan como selector cíclico de paletas para P1 (`△` anterior / `▽` siguiente).
- **Paletas seleccionables (`CPU_PADDLE_CHOICES`):** Incluye `NULL` (paleta sin habilidades) además de todas las del menú de 2 Jugadores: `WHITE` (aleatoria), `GREEN` (Tezuka), `CYAN` (Hielo), `YELLOW` (Amarilla) y `PINK` (Rosa).
- **Indicador CSS sin estilos inline:** Se añadió la insignia `#touch-right-paddle-label` dentro de `#touch-zone-right` (visible solo con `.touch-zone--selector` en móvil 1P), estilizada con `data-paddle` en `public/styles/touch-game.css` y `public/styles/responsive.css`.
- **Limpieza unificada en `AbilityController`:** Se centralizó el cambio de paleta de P1 en `selectCpuPaddle()` / `cycleCpuPaddle()` y `clearAllP1Abilities()` para garantizar que cualquier transición limpie todas las habilidades previas (incluyendo rosa, amarilla, hielo, Tezuka y blanca aleatoria).
- **Modo 2 Players y PC intactos:** En `2 Players` móvil, las flechas derechas conservan el control de P2; en escritorio, los controles táctiles permanecen ocultos.

### Verificación
- `npx tsc --noEmit` ✅
- `pnpm run build-nolog` ✅
- `tests/desktop-no-touch-controls.spec.ts` (`1 passed`) ✅
- Probe Playwright móvil (`844×390`): ciclo completo `NULL → WHITE → GREEN → CYAN → YELLOW → PINK → NULL` y reverso `NULL → PINK`, activando correctamente aura y habilidades en partida ✅

## Menú y World of Ice: ajustes de flujo/cristales (2026-12-04)

### Menú
- **1 JUGADOR:** flujo `1 PLAYER -> modo de juego -> dificultad -> partida` (sin selección de paletas en 1P; los skins secretos siguen en partida).
- **2 JUGADORES:** conserva `2 PLAYERS -> modo de juego -> selección de paletas`.
- **Volver atrás:** en 1P, desde dificultad vuelve a modo de juego y desde modo de juego vuelve al menú principal; la dificultad y el modo recuerdan la última selección.
- **UI:** dificultad, modo de juego y selección de paletas usan paneles de cristal con resaltado de opción seleccionada para que el contenido se sienta más agrupado y legible.

### World of Ice
- **Cristales:** pasan de 5 a **7**, cada uno con variante visual distinta.
- **Tamaño:** radio de colisión `23.4 -> 20` (~15% menor) y escala visual reducida ~15%.
- **Ruptura por rival:** rompe **solo el cristal tocado**; no se regenera automáticamente (queda roto hasta reactivación/ronda).
- **Ruptura por dueño:** rompe **todos los cristales**, congela al rival y programa regeneración tras `RESPAWN_DELAY_MS` (comportamiento anterior restaurado).
- **Tannhäuser Serve:** se elimina el efecto visual de carril/flash; al golpear una pared mientras el saque Tannhäuser está activo, la bola recibe un boost de velocidad del **15%** (capado al máximo de velocidad).

### Verificación
- `npx tsc --noEmit` ✅.
- Probe Playwright (lógica hielo): 7 cristales iniciales; rival rompe 1 → quedan 6; dueño rompe todos → congela y se programa respawn ✅.
- Probe Playwright (menú 1P): dificultad seleccionada se conserva y la partida inicia con `cpu/medium/tennis` ✅.

## Paleta rosa: Wonder Castle, exclusión Tightrope/TD Hell y curva menor (2026-12-04)

### Cambios
- **Wonder Castle:** ahora solo se desactiva cuando el **rival** provoca un rebote de la bola contra la pared. Si el rebote lo provoca la propia bola del jugador rosa, el boost sigue activo. Se vuelve a activar con cada golpe de la paleta rosa.
  - `BallPhysics` cambia `wallBounceSinceLastPaddleHit` por `opponentWallBounce`; solo se marca si el último en golpear no es rosa (`lastHitter !== null && !lastHitterIsPink`).
  - `Game.isPinkWonderCastleBoostActive()` usa `ballPhysics.isOpponentWallBounceActive()`.
- **Exclusión Tightrope → TD Hell:** mientras dura el tiro especial de Tightrope Walking (paseo sobre la red + arco posterior), Temporal Difference Hell **no aplica su efecto**. Se marca `tightropeShotActive` al iniciar el paseo y se limpia con el siguiente golpe de paleta, saque o bola detenida.
- **Curva de Temporal Difference Hell más pequeña:** constantes propias `HELL_LAUNCH_ANGLE = 0.92 rad (~53°)` y `HELL_END_ANGLE = 0.22 rad (~13°)`; Tightrope conserva `1.15 → 0.28 rad (~66° → ~16°)`.
- **Zonas rojas:** se elimina su visualización (rectángulos rojos) de `Game.create()`. La detección de la zona sigue activa con `ZONE_HALF_WIDTH = 67.5`.

### Verificación (Playwright + Chromium)
- Wonder Castle:
  - Rebote de la bola rosa: `opponentBounce=false`, `boost=true` ✅
  - Rebote provocado por el rival: `opponentBounce=true`, `boost=false` ✅
  - Nuevo golpe rosa: `opponentBounce=false`, `boost=true` ✅
- TD Hell suprimido tras Tightrope: rebote normal a `61.9°` (conserva la dirección de entrada), frente a `52.7°` cuando TD Hell sí aplica. ✅
- Captura `no_red_zones.png`: sin rectángulos rojos en las paredes. ✅
- `npx tsc --noEmit` ✅.

## Paleta rosa: TD Hell en cada pared y Tightrope caminando la red (2026-12-03)

### Cambios de diseño (sustituyen al bloque anterior de Tightrope)
- **Temporal Difference Hell (activo):** usa la **misma curva progresiva** que Tightrope Walking (~66° → ~16°), pero se aplica en **cada rebote de pared superior/inferior** mientras la última en golpear sea la paleta rosa. Se rearma en cada golpe rosa y se desactiva solo si el rival es el último en golpear (no afecta a la bola del rival).
- **Tightrope Walking:** al tocar una zona roja, la bola **pega a la red (x=400)** y "camina" en vertical durante ~900 ms (velocidad fija de 300 px/s) y después sale en arco hacia el rival con la velocidad que traía. La zona roja sigue siendo el disparador especial (una vez por golpe rosa).
- La curva y el paseo se cancelan al golpe de paleta, al saque, al detener la bola y al terminar (o al llegar a la pared opuesta).
- **Zonas rojas +50%** se mantiene: `ZONE_HALF_WIDTH = 67.5` (135 px de ancho).

### Arquitectura
- Nuevo `src/game/scenes/game/pink-trajectory.ts` (203 líneas) con `PinkTrajectory`: zonas, constantes de arco, paseo sobre la red y curva progresiva. `ball-physics.ts` queda en 451 líneas (<500).
- `BallPhysics` delega: `startWalk`, `startHellBounce`, `updatePinkTrajectory(delta)`; `resolveWallBounce` ya no tiene la lógica de ±15° aleatoria.
- `Game.ts` y `ability-controller.ts` vuelven a poner `pinkTemporalDifferenceHellActive = true` con la paleta rosa.

### Verificación (Playwright + Chromium)
- `npx tsc --noEmit` ✅.
- **TD Hell** (pared superior, fuera de zona): `(120,-300)` → `(174.6, 271.9)` (~57°) → `(310.5, 89.3)` (~16°) ↗. Pared inferior y rosa P2: sale hacia el rival (izquierda) y se aplana. ✅
- **Sin TD Hell** (último en golpear no es rosa): rebote normal `(150, 280)` → `(150, -280)`. ✅
- **Tightrope**: entra a la zona inferior en `(363,575)`, se clava en `x=400`, camina `y 545 → 350` con `vx=0`, y sale en arco `(218.6,-214.1)` → `(289.9,-97.7)` hacia el rival. Captura `tightrope_walk.png` con la estela vertical sobre la red. ✅

## Paleta rosa: Tightrope Walking curvo y Temporal Difference Hell inactivo (2026-12-03)

### Problema detectado (reproducido con Playwright)
- La implementación anterior de Tightrope Walking apuntaba la bola al **punto rojo opuesto** (misma X central). Como la bola entra cerca del centro, `dx` era casi 0 y la velocidad salía casi vertical (`vx≈9`, `vy≈-230`).
- Resultado: la bola rebotaba entre las paredes superior/inferior pegada a la línea central, derivando lentamente ("se cruza alrededor de sí misma") hasta salir disparada al azar. Es el bug reportado.

### Nuevo comportamiento de Tightrope Walking
- Al tocar una zona roja (pared superior o inferior), la bola **rebota y describe un arco hacia el rival**, como en el dibujo de referencia: sale con un ángulo pronunciado (~66°) y gira progresivamente hacia la horizontal (~16°).
- Se conserva siempre el sentido horizontal de llegada, así que la bola se dirige al lado contrario de la cancha y **nunca** se queda rebotando en vertical.
- La curva se cancela al golpe de paleta, al siguiente rebote de pared, en el saque y al detener la bola.
- El golpe de la paleta rosa rearma Tightrope Walking para el siguiente toque en zona.
- **Zonas rojas +50%:** `TIGHTROPE_ZONE_HALF_WIDTH` pasa de `45` a `67.5` (ancho 90 → 135 px). La visualización usa la misma constante, así que crece sola.

### Temporal Difference Hell
- **Desactivado de momento** (no se activa en `handlePaddleHit`, ni al activar la paleta rosa con `M`, ni en `init`). Se conserva su código de curva ±15° por si se retoma después.

### Archivos
- `src/game/scenes/game/ball-physics.ts`: nuevas constantes y lógica de curva (`beginTightropeCurve`, `updateTightropeCurve`, `endTightropeCurve`); se elimina la lógica vieja `tightropeInFlight`/`savedVx`; `resolveWallBounce` ya no apunta al punto opuesto.
- `src/game/scenes/Game.ts`: `updateTightropeCurve(delta)` en el loop; estado inicial rosa con temporal en `false`.
- `src/game/scenes/game/ability-controller.ts`: al activar rosa, tightrope `true` y temporal `false`.
- `src/main.ts`: en DEV se expone `window.__PONG_GAME__` para pruebas automatizadas (mismo patrón que `__PONG_DEBUG__`).

### Verificación (Playwright + Chromium)
- `npx tsc --noEmit` ✅ sin errores.
- Trayectoria frame a frame:
  - Zona inferior, hacia la derecha: `(105,-234)` → `(246,-71)` (arco arriba-derecha que se aplana).
  - Zona superior, hacia la derecha: `(105,234)` → `(246,71)` (arco abajo-derecha).
  - Zona inferior, hacia la izquierda: `(-122,-226)` → `(-246,-71)` (arco arriba-izquierda).
- End-to-end: golpe real de paleta rosa → `lastHitter=1`, `tightrope=true`, `temporal=false`; la bola entra en zona y curva hacia el rival sin quedarse vertical. ✅

## Atajo Tezuka N y paleta rosa (estructura inicial) (2026-12-03)

### Cambios
- **Tezuka 1P:** el atajo secreto para activar/desactivar Tezuka Zone en 1 Jugador vs CPU pasa de `T` a `N`.
- **Paleta rosa:** se añade el skin `pink` al modelo (`PaddleSkin`), selección simultánea 2P, aura neón rosa, y atajo secreto `M` en 1P vs CPU.
- **Exclusión mutua 1P:** `M` alterna la paleta rosa y desactiva Tezuka/Hielo/Amarilla/Blanca aleatoria; los otros atajos (`N/K/O/R`) sobrescriben la rosa como cualquier otro skin de atajo.
- **Habilidades rosa:** pendientes de especificación por el usuario. No se inventó lógica de habilidad; solo está la estructura/selección/toggle.

### Archivos
- `src/game/types.ts`: añade `pink` a `PaddleSkin`.
- `src/game/scenes/mainMenu/menuState.ts`: añade `pink` a `PADDLE_SKINS` y `PADDLE_SKIN_LABELS`.
- `src/game/effects/paddle-aura.ts`: añade colores de aura/chispas para `pink`.
- `src/game/scenes/mainMenu/PaddleSelectView.ts`: ajusta layout para 5 paletas.
- `src/game/scenes/game/ability-controller.ts`: `toggleEasterEggPink()` y comentarios de exclusión mutua actualizados.
- `src/game/scenes/Game.ts`: keybind `N` para Tezuka, `M` para rosa, delegado `toggleEasterEggPink()`.
- `tests/tezuka-zone.spec.ts`, `tests/match-modes.spec.ts`: actualizados a `KeyN`.
- `README.md`: documenta 5 paletas y atajos secretos `N/K/O/R/M`.

### Verificación
- Pendiente: `npx tsc --noEmit`, build y smoke Playwright tras cerrar la especificación de habilidades rosa.

## Paleta blanca: habilidades amarillas y atajo R (2026-12-02)

### Cambios
- La paleta blanca ahora puede usar habilidades amarillas en su pool aleatorio secreto, excepto Synchro.
- **Saque (aleatorio):** `tannhauser_serve` o `spin_serve`. `spin_serve` aplica arco alto de Moon Volley y arma la curva de Spin Serve tras el primer rebote en pared.
- **Peloteo (bolsa sin repetición consecutiva):** `tezuka_zone`, `tezuka_phantom`, `world_of_ice`, `moon_volley`.
- **Moon Volley** (blanca): mientras está activa, cada golpe real de la blanca lanza el arco alto hacia el lado de la devolución.
- **Atajo R (1P vs CPU):** alterna el modo de habilidades aleatorias secretas para P1. Mutuamente excluyente con T/K/O. Al activarse, prepara una habilidad para el punto actual.

### Archivos
- `src/game/logic/random-white-paddle.ts`: nuevos tipos `spin_serve`, `moon_volley`; bolsa de 4 habilidades de peloteo; saque aleatorio entre Tannhäuser y Spin Serve; `setEnabled()`.
- `src/game/scenes/game/ability-controller.ts`: `toggleEasterEggWhite()`, `disableWhiteRandom()`, manejo de `spin_serve/moon_volley` en `applyWhitePaddleAbility`, exclusión mutua con T/K/O.
- `src/game/scenes/game/ball-physics.ts`: Moon Volley/Spin Serve también se activan si la blanca tiene la habilidad correspondiente.
- `src/game/scenes/game/yellow-controller.ts`: `getMoonVolleyAngle()` sin guard de enabled.
- `src/game/scenes/Game.ts`: tecla R y wiring.

### Verificación
- `npx tsc --noEmit` ✅
- `pnpm build-nolog` ✅
- Playwright smoke (dev, 1P con R activo): `moon_volley` activa arco alto en golpe real; `spin_serve` en saque arma Moon Volley + Spin Serve; toggle R on/off ✅

## Paleta amarilla: Moon Volley (2026-12-02)

### Comportamiento
- Cada golpe de la paleta amarilla **real** sale en un arco alto amarillo hacia el lado de la devolucion; tambien el saque.
- El clon de Synchro queda excluido: nunca activa ni hereda la Moon Volley.
- En el saque, el arco alto sustituye al angulo oblicuo del Spin Serve. El Spin Serve conserva su estela base y su curvatura: se arma en el golpe y se activa tras el primer rebote en pared.
- La Moon Volley termina al tocar una paleta, al rebotar en una pared, al alcanzar su duracion maxima o al limpiar la ronda.

### Fisica
- Angulo de salida aleatorio entre `0.78` y `0.95` rad (44.7-54.4 grados), con signo segun el lado de la devolucion (arriba o abajo; centrado aleatorio).
- La direccion de la bola gira hacia el lado opuesto al lanzamiento a `0.9 rad/s` hasta completar el doble del angulo de salida, con limite de seguridad de `1800 ms`.
- El angulo absoluto se mantiene acotado por `SPIN_MAX_ABS_ANGLE` (60 grados) para evitar trayectorias verticales.

### Efecto visual
- Nuevo `MoonVolleyEffect`: estela ancha amarilla con mezcla aditiva (`BlendModes.ADD`), halo en la cabeza y desvanecido de 240 ms.
- La estela base del Spin Serve (halo compacto, puntos giratorios) sigue visible en todo momento.

### Implementacion
- `src/game/logic/yellow-abilities.ts`: estado y avance de la Moon Volley; `resetRound`/`resetMatch` la limpian.
- `src/game/scenes/game/yellow-controller.ts`: crea el efecto, calcula el angulo, aplica la curva y expone `clearEffects()`.
- `src/game/scenes/game/ball-physics.ts`: lanza el arco en cada golpe real, lo cancela al rebotar en pared y lo excluye del clon.
- `src/game/config/abilities.ts`: constantes de la Moon Volley; se retiraron `SPIN_SERVE_MIN_ANGLE` y `SPIN_SERVE_MAX_ANGLE` porque el saque ya usa el arco alto.
- `src/game/scenes/Game.ts`: `restartGame`/`goToMenu` usan `yellow.destroy()` y `finishGame` usa `yellow.clearEffects()`.

### Verificacion
- `npx tsc --noEmit` sin errores.
- `pnpm build-nolog` build de produccion exitoso.
- Playwright (Chromium) con P1 YELLOW vs P2 CYAN:
  - Golpe real: `moonVolleyActive=true`, `spinArmed=true` en saque, arco alto segun el lado de devolucion y estela visible.
  - Clon: `handleSynchroHit` devuelve la bola sin activar la Moon Volley.
  - La Moon Volley se desactiva al terminar la duracion y no deja errores de pagina.

## La Phantom se apaga al devolver la pelota (2026-11-13)

### Problema
`handlePaddleHit()` apagaba la `phantomActive` del rival, pero **no invalidaba `lastHitter`**. Si el devolvedor no tenía la habilidad activada, el `lastHitter` seguía apuntando al golpeador anterior y su `zoneActive` continuaba en `true`; un rebote de pared posterior volvía a activar la Phantom del jugador que ya no tenía la pelota.

### Comportamiento correcto
- La Phantom **solo se activa con los rebotes de pared del golpe actual** del jugador que tiene la Tezuka Zone activa.
- En cuanto el rival devuelve la pelota:
  - `oppState.phantomActive = false` apaga la Phantom inmediatamente.
  - `lastHitter = null` invalida el golpe anterior, de modo que los rebotes siguientes **no pueden reactivarla**.
  - Si el devolvedor tiene la habilidad activa, pasa a ser el nuevo `lastHitter` y su propia Phantom podrá activarse con los rebotes de su golpe.

### Archivo modificado
- `src/game/logic/tezuka-zone.ts`: `handlePaddleHit()` reinicia `lastHitter` antes de evaluar el nuevo golpe.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.
- `npx playwright test --config playwright.capture.config.ts -g "TEZUKA ZONE"` → ✅ 1 test pasado.


## World of Ice + Tannhäuser Serve (2026-11-13)

### Nuevas habilidades activadas con la tecla "K" (solo Jugador 1)

#### World of Ice
- Al activar `K`, se generan **4 cristales de hielo** en la **zona central del campo** (x: 260–540, y: 140–460), lejos de las paletas y paredes.
- Cada frame se comprueba si la bola toca un cristal (colisión círculo-círculo).
- Al tocarlo: el cristal se rompe con efecto visual y sonido, y **aparece otro inmediatamente** en una posición válida, manteniendo siempre 3 activos.
- Si el último golpeador es **P1**, el rival (P2) se congela durante **1 segundo**: su paleta se detiene en su posición actual y se ignoran teclado, táctil e IA. Se le cancelan sus habilidades activas (Tezuka Zone/Phantom si las tuviera).
- Si el último golpeador es P2, el cristal se rompe y reaparece, pero **no se congela a nadie** — se premia la precisión de P1.
- Al terminar el segundo de congelado, P2 recupera el control sin saltos de posición.

#### Tannhäuser Serve
- Cuando `K` está activo y **P1 sirve** (`direction === 1`), la bola sale en **línea recta** con un ángulo aleatorio de ±8.6° y velocidad **500 px/s**.
- **No rebota en paredes** durante el saque (early return en `updateWalls`).
- Es **devolvible**: el primer golpe de paleta termina el saque especial y devuelve la física normal.
- Se muestra un carril de hielo visual y un destello inicial al servir.

#### Saque (alternancia estricta)
- El primer saque es aleatorio.
- Después de cada punto, sirve quien **NO sirvió el punto anterior** (1 → 2 → 1 → 2...), independientemente de quién va ganando.
- Se rastrea con `lastServeDirection`, inicializado en `startCountdown()` y actualizado en `scorePoint()`.

#### Corrección: Tannhäuser no se activaba si P1 iba perdiendo (2026-11-13)
- **Bug:** la condición `!p1IsLosing` impedía el saque especial cuando P1 tenía menos puntos que P2, aunque K estuviera activo.
- **Solución:** se eliminó esa condición. Ahora Tannhäuser se activa siempre que **P1 sirva** (`direction === 1`) y **K esté encendido**, sin importar el marcador.
- **Verificado con Playwright:** estado capturado durante el saque → `active: true`, `enabled: true`, velocidad `(499, 23)` (línea casi horizontal, sin rebotes). La captura muestra el carril de hielo cian y el destello inicial.
- **Importante:** Tannhäuser solo aplica al saque de P1, no al de P2. Para verlo, presionar `K` antes de que P1 sirva; el HUD debe mostrar `K: ICE ON`.

#### Archivos nuevos
- `src/game/config/abilities.ts`: constantes de balance (cristales, congelación, saque Tannhäuser).
- `src/game/logic/ice-abilities.ts`: lógica pura (estado, cristales, congelado, saque, colisiones).
- `src/game/effects/world-of-ice.ts`: renderizado de cristales, ruptura y bloque de congelación.
- `src/game/effects/tannhauser-serve.ts`: carril de hielo y destello del saque.

#### Archivos modificados
- `src/game/logic/tezuka-zone.ts`: añadido `cancelAbilities(player)` para apagar Zone/Phantom del jugador congelado.
- `src/game/scenes/Game.ts`: integración de `IceAbilitiesManager`, `WorldOfIceEffect`, `TannhauserServeEffect`; tecla `K`; lógica de update, saque, paredes, golpe de paleta y limpieza; indicador HUD `K: ICE ON/OFF`.
- `src/game/ui/hud.ts`: pie de controles actualizado a `F: FULLSCREEN   P: PAUSE   T: TEZUKA   K: ICE`.

#### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.

## Paleta Blanca en 2 Jugadores: Habilidades Ocultas y sin Repetición (2026-11-27)

### Comportamiento nuevo
- **Habilidades activas pero secretas:** La paleta blanca sigue activando aleatoriamente Tannhäuser Serve, Tezuka Zone, Tezuka Phantom y World of Ice, pero ya **no muestra en el HUD** qué habilidad está usando.
- **Sin cambio de color:** El aura de la paleta blanca permanece siempre blanca. Se eliminaron las llamadas `setSkin('green' | 'cyan')` que teñían la paleta según la habilidad activa.
- **Sin repetición consecutiva:** `RandomWhitePaddleManager` reparte las tres habilidades de peloteo en una bolsa (Fisher-Yates): cada ciclo usa Tezuka Zone, Tezuka Phantom y World of Ice una sola vez, y el nuevo ciclo nunca empieza con la misma habilidad con la que terminó el anterior.
- **Limpieza correcta entre habilidades:** Al cambiar de habilidad, se desactiva únicamente el estado temporal de Tezuka del jugador blanco y se restaura el `tezukaPlayer` legítimo (paleta verde) o se apaga. El hielo vuelve a su dueño legítimo (paleta celeste) o se limpia si nadie lo usa.
- **Sin sonido de cambio:** Se eliminaron los `playSfx('button_hover')` que delataban cada cambio de habilidad.

### Archivos modificados
- `src/game/logic/random-white-paddle.ts`: bolsa de habilidades (`remainingAbilities`) + `lastAbility`, eliminación de helpers de presentación (`getAbilityLabel`, `getAbilityColor`, `getAuraSkin`).
- `src/game/scenes/Game.ts`: `applyWhitePaddleAbility()` sin HUD ni cambio de aura; limpieza de estados temporal de Tezuka/Hielo; `scorePoint()` ya no resetea el aura.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.
- Playwright (2P, P1 blanca vs P2 verde): 60 sorteos en ciclos completos de 3 habilidades distintas, sin repeticiones consecutivas, aura siempre `white`, HUD sin textos de habilidad, Tezuka/Hielo activándose y limpiándose correctamente → ✅ tests pasados.
- `tests/match-modes.spec.ts` (P1 verde vs P2 celeste) → ✅ 1/1 test pasado.

## HUD sin avisos y condiciones de activación (2026-11-27)

### Cambios
- **Sin textos de estado de habilidades:** Se eliminó el mensaje `PLAYER 1/2 FROZEN` del HUD al romper cristales. El bloqueo se comunica únicamente con el efecto visual de hielo. No queda ningún texto en partida que anuncie congelación ni habilidad activa (solo permanecen marcador, temporizador y estado de partido).
- **Tezuka Zone / Tezuka Phantom con requisito:** La paleta blanca debe golpear la pelota al menos una vez en el punto actual. Si sale una de estas habilidades antes del primer golpe (ej. rival saca), queda en espera (`whitePendingAbility`) y se activa automáticamente en el primer golpe de la paleta blanca (`whiteHasHit` se reinicia en cada saque).
- **Tannhäuser Serve solo en saque:** Se hizo explícito que la condición `serveInFlight` es obligatoria; el sorteo solo puede entregar Tannhäuser al preparar el saque de la paleta blanca, nunca a mitad del peloteo.
- **World of Ice sin condición:** Puede activarse al preparar el saque o tras cualquier devolución del rival.

### Archivos modificados
- `src/game/scenes/Game.ts`: `whiteHasHit` / `whitePendingAbility`, activación diferida de Tezuka en `handlePaddleHit`, comentario/flujo de Tannhäuser y sin `hud.status` al congelar.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- Playwright (2P local, P1 blanca vs P2 verde): Tezuka antes del primer golpe queda en espera y se activa al golpear; Tannhäuser no se activa a mitad de peloteo; HUD sin textos de habilidad/congelación → ✅ 1/1 test pasado.

## Límite de 500 líneas por archivo (2026-11-27)

### Cambios
- `public/style.css` pasa a ser un agregador de `@import` y el CSS se distribuye en `public/styles/base.css`, `touch-orientation.css`, `touch-game.css`, `touch-nav.css` y `responsive.css`.
- `src/game/ui/touch-controls.ts` pasa a ser una fachada; la lógica se divide en `touch-shared.ts`, `touch-fullscreen.ts`, `touch-orientation.ts`, `touch-game.ts` y `touch-navigation.ts`, conservando los listeners globales y todas las APIs públicas.
- El historial antiguo de `DEV_LOG.md` se movió a `DEV_LOG_ARCHIVE.md`; `DEV_LOG.md` conserva las entradas recientes.

- `src/game/scenes/Game.ts` (1400 → 462 líneas) delega en módulos de `src/game/scenes/game/`: `scene-api`, `pause-controller`, `input-controller`, `ability-controller`, `tezuka-controller`, `ice-controller`, `ball-physics` y `match-controller`. La escena conserva el ciclo de vida, el debug hook, los bindings y las transiciones.
- `src/game/scenes/MainMenu.ts` (1155 → 250 líneas) delega en `src/game/scenes/mainMenu/`: `menuState`, `MenuView`, `PaddleSelectView`, `MenuDecorations`, `PaddleSelectController` y `NavigationController`. El mapa de teclado y el flujo de selección permanecen intactos.

### Nota
- `pnpm-lock.yaml` es un artefacto generado por pnpm y no se divide: cualquier partición manual rompería la instalación de dependencias. Los binarios de audio/imágenes tampoco se cuentan como código.

### Verificación
- Recuento físico de líneas: todos los archivos de código/CSS/documentación quedan por debajo de 500 (salvo el lockfile generado).
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.
- Playwright completo: 5/6 tests en la ejecución concurrente; el fallo fue un timeout intermitente al esperar el log de Preloader en `match-modes`. Reejecutado individualmente → ✅ 1/1.
- Playwright de habilidades de la paleta blanca tras la división → ✅ 1/1 (Tezuka diferida, Tannhäuser solo en saque, HUD sin textos).

## Fix: hielo en Blanca vs Celeste (2026-11-27)

### Problema
- El jugador congelado se infería del `lastBallHitter`, así que el bloque saltaba de paleta si la bola tocaba otra paleta durante la congelación.
- La habilidad oculta `world_of_ice` de la paleta blanca sobrescribía `icePlayer`, dejando a la paleta celeste sin su dueño natural: al romper cristales no congelaba a la blanca y rompía solo un cristal.

### Cambios
- `src/game/logic/ice-abilities.ts`: nuevo estado `frozenPlayer`; `freezeOpponent(hitter, duration)` fija el objetivo, `getFrozenPlayer()` lo expone y `tick()` lo limpia al terminar. `resetRound()`/`setEnabled(false)` también lo limpian.
- `src/game/scenes/game/ice-ownership.ts`: distingue al dueño celeste, al dueño natural (atajos 1P) y a la habilidad oculta blanca. `isIceOwnerHit()` permite que ambos dueños rompan todos los cristales y congelen al rival.
- `src/game/scenes/game/ability-controller.ts`: al cambiar la habilidad blanca, el hielo vuelve siempre a la paleta celeste; la habilidad blanca nunca desactiva el hielo ajeno.
- `src/game/scenes/game/ball-physics.ts`: Tannhäuser de la celeste usa al dueño natural, aunque la blanca tenga World of Ice activo.
- `src/game/scenes/game/ice-controller.ts` y `input-controller.ts`: el bloque y la inmovilización usan `frozenPlayer`, no el último golpeador.

### Verificación
- Playwright temporal (P1 blanca vs P2 celeste, blanca con `world_of_ice`): la celeste rompe los 3 cristales, congela a la blanca, el objetivo no cambia al cambiar `lastBallHitter`, la paleta blanca no se mueve con `W` y el HUD sigue sin textos → ✅ 1/1.
- Playwright temporal de Tannhäuser de la celeste con habilidad blanca activa → ✅ 1/1.
- `npx tsc --noEmit` → ✅ sin errores. `pnpm build-nolog` → ✅ build correcto.
- Suite completa: 5/6 en concurrente por el timeout intermitente ya conocido; `match-modes` reejecutado individualmente → ✅ 1/1.

## README actualizado (2026-11-27)

- `README.md` documenta los tipos de partida, selección simultánea de paletas, habilidades visibles y secretas, HUD sin avisos, controles táctiles, bloqueo de orientación, estructura modular y excepción del lockfile generado.
- Se corrigieron datos obsoletos: la música es MP3, los efectos son WAV con `ice_crush.wav`, el tamaño aproximado es 11.41 MB y el móvil ya no requiere teclado físico.

## Selector de paletas en inglés (2026-11-27)

- `src/game/scenes/mainMenu/PaddleSelectView.ts`: las etiquetas de estilos pasan de `BLANCA / VERDE / CELESTE` a `WHITE / GREEN / CYAN` para mantener toda la UI en inglés.
- Verificación: `npx tsc --noEmit` ✅ y Playwright `match-modes` ✅ 1/1.

## Fix: fin de World of Ice blanca y convivencia con Tezuka verde (2026-11-27)

### Problema
- Al cambiar la habilidad oculta de la paleta blanca tras una devolución del rival, los cristales de su World of Ice quedaban en un estado ambiguo: se podían limpiar sin animación, reaparecer automáticamente o congelar al rival aunque la habilidad ya no estuviera activa.
- Una habilidad de la paleta blanca sobrescribía el único `tezukaPlayer`, de modo que la paleta verde perdía su Tezuka Zone / Phantom aunque no hubiera sido congelada ni hubiera cambiado su estado.

### Comportamiento correcto
- Cuando la habilidad blanca pasa de `world_of_ice` a otra:
  - Sin paleta celeste, todos los cristales estallan, **no se congela a nadie** y **no se programa reaparición**. Solo vuelven a aparecer si la blanca activa World of Ice de nuevo.
  - Con paleta celeste, el hielo permanece como propiedad permanente de la celeste (no se rompe ni se apaga).
- Tezuka Zone / Phantom de la paleta verde siguen activos mientras la blanca usa cualquier habilidad oculta. La zona se aplica al jugador que recibe la bola y tiene el efecto activo, no a un único `tezukaPlayer`.
- Las esquirlas de la ruptura terminan su animación aunque World of Ice ya esté desactivado.

### Cambios
- `src/game/logic/ice-abilities.ts`: nuevo `shatterAllWithoutRespawn()`; `setEnabled(false)` y `cancelForPlayer()` también reinician `respawnTimerMs`.
- `src/game/scenes/game/ability-controller.ts`: `applyWhitePaddleAbility(ability, previousAbility?)` recibe la habilidad anterior desde `onRivalPaddleHit()` y llama a `deactivateWhiteIce()` antes de aplicar la nueva. La limpieza de Tezuka blanca no toca el estado verde.
- `src/game/logic/tezuka-zone.ts`: `incomingPlayer` permite que la recepción de la blanca coexista con el último golpe de la verde; `registerWallHit()` y `shouldApplyPhantomBounce()` evalúan ambos jugadores.
- `src/game/scenes/game/tezuka-controller.ts`: la succión se decide por `isTezukaZoneActive(player)` y dirección de la bola, sin depender de un único `tezukaPlayer`.
- `src/game/scenes/game/ice-controller.ts`: `updateShatter(delta)` se ejecuta también cuando el hielo está apagado.

### Verificación
- Playwright temporal (P1 blanca vs P2 verde): al cambiar `world_of_ice` → `tezuka_zone` tras devolución del rival hay 0 cristales, `iceEnabled=false`, sin congelado, `respawnTimerMs=0`, 5 animaciones de ruptura, sin texto de habilidad en el HUD y sin reaparición; al reactivar World of Ice vuelven los 5 cristales → ✅.
- Playwright temporal (P1 blanca vs P2 verde): Tezuka verde sigue habilitado, con zona y Phantom activas, y el rebote de pared mantiene la Phantom → ✅.
- Playwright temporal (P1 blanca vs P2 celeste): al cambiar de habilidad, `icePlayer=2`, el hielo sigue habilitado y los 5 cristales permanecen → ✅.
- Playwright temporal: las esquirlas pasan de 5 a 0 aunque `iceEnabled=false` → ✅.
- `npx tsc --noEmit` → ✅ sin errores. `pnpm build-nolog` → ✅ build de producción exitoso.
- Suite capture: 5/6 en concurrente por el timeout intermitente ya conocido del log de Preloader en `match-modes`; reejecutado individualmente → ✅ 1/1.
- `README.md`: documenta los cinco cristales, la limpieza sin reaparición, la excepción celeste y la convivencia con Tezuka verde.


## Paleta amarilla: Spin Serve y Synchro (2026-12-01)

### Nuevo contenido
- Cuarta skin `yellow` seleccionable en 2 Jugadores local. Mantiene el cuerpo de la paleta y comunica el color con un aura dorada.
- `PADDLE_SKINS` centraliza el orden WHITE / GREEN / CYAN / YELLOW y el selector deja de usar el modulo fijo de 3.
- En 1 Jugador vs CPU, la tecla `O` activa/desactiva la paleta amarilla para P1. Es mutuamente excluyente con `T` (Tezuka) y `K` (Hielo).

### Spin Serve
- Solo se aplica al primer golpe de la amarilla con `serveInFlight` activo.
- El saque sale con un angulo aleatorio de 18.3 a 27.5 grados y despues la bola curva su vector de velocidad manteniendo la rapidez.
- La curvatura total esta acotada a ~26 grados y el angulo absoluto a ~60 grados para evitar trayectorias verticales o bucles.
- Efecto visual: estela amarilla y tres puntos girando sobre la bola.
- El efecto termina cuando cualquier paleta devuelve la bola o cuando se reinicia el punto.

### Synchro
- Cada golpe de la amarilla suma al contador. El umbral se sortea entre 4 y 8 golpes y se vuelve a sortear tras cada invocacion.
- El clon aparece en x=300 (P1) o x=500 (P2), delante de la paleta duena, y copia la velocidad vertical de la paleta con signo invertido.
- Solo intercepta la bola cuando viaja hacia la paleta duena, para no bloquear el propio tiro.
- Devuelve la bola hacia el lado rival y dura 3 rebotes totales (paredes, paletas o el propio clon). Se limpia al terminar el punto, en pausa, Game Over y reinicio.

### Fix importante: crash al generar el clon
- `SynchroCloneEffect` usaba `Phaser.Math.Clamp` como global. En el build ESM de Phaser 4 ese global no existe, asi que el primer spawn lanzaba `ReferenceError: Phaser is not defined` y detenia el Game Loop.
- Se sustituyo por `import { Math as PhaserMath } from 'phaser'` y `PhaserMath.Clamp`, siguiendo el patron del resto del proyecto.

### Archivos
- Nuevos: `src/game/logic/yellow-abilities.ts`, `src/game/effects/spin-serve.ts`, `src/game/effects/synchro-clone.ts`, `src/game/scenes/game/yellow-controller.ts`.
- Integracion: `types.ts`, `menuState.ts`, `PaddleSelectView.ts`, `PaddleSelectController.ts`, `paddle-aura.ts`, `abilities.ts`, `Game.ts`, `scene-api.ts`, `ball-physics.ts`, `match-controller.ts`, `ability-controller.ts`.
- `Game.ts` queda en 496 lineas; toda la logica nueva vive en archivos dedicados.

### Verificacion
- `npx tsc --noEmit` sin errores.
- `pnpm build-nolog` build de produccion exitoso.
- Smoke test Playwright con Chromium real:
  - 2P: P1 YELLOW vs P2 CYAN; `yellowPlayer=1`, aura amarilla.
  - Spin Serve: angulo de saque 0.35-0.48 rad y curvatura visible en vuelo.
  - Synchro: clon en x=300, 3 rebotes, movimiento inverso (paleta sube 177 px, clon baja 177 px).
  - Intercepcion real: la bola vuelve hacia el rival y el impacto descuenta 1 rebote.
  - 1P: `O` activa amarilla, `T` activa Tezuka y `K` activa Hielo, siempre excluyentes.
  - Cero errores de pagina tras el fix.
- Capturas: `test-screenshots/yellow-paddle-select.png`, `test-screenshots/yellow-synchro-clone.png`, `test-screenshots/yellow-1p-key-o.png`.


## Ajuste temporal Synchro amarillo (2026-12-01)

- Diseño del clon actualizado: silueta rectangular igual a la paleta real, color amarillo neón con glow, para que se lea como paleta amarilla.
- Posición de spawn: espejo vertical respecto al centro (`GAME_HEIGHT - ownerPaddle.y`). Si la paleta dueña está arriba, el clon aparece abajo.
- Comportamiento temporal solicitado para pruebas: el clon se genera cada 5 s (`SYNCHRO_SPAWN_INTERVAL_MS`) y solo desaparece 10 s después de tocar la pelota (`SYNCHRO_DESPAWN_AFTER_HIT_MS`).
- Se eliminó la lógica temporal de umbral por golpes/rebotes del clon; `BallPhysics.handleSynchroHit` ahora marca el impacto y `YellowController` gestiona timers de spawn/despawn.


## Ajuste Synchro/Spin Serve amarillo (2026-12-01)

- Synchro: el clon aparece al inicio de la partida y permanece activo; ya no usa timer de 5 s ni desaparicion a los 10 s tras impacto.
- El clon no intercepta el saque (`serveInFlight` guard en collider y en `handleSynchroHit`).
- `resetRound`/`ensureClone` reponen el clon visual si hace falta, manteniendo la posicion espejo vertical respecto al centro.
- Spin Serve: el saque amarillo sale hacia arriba (angulo negativo) y la curvatura lo empuja hacia abajo, creando el efecto "parece subir pero cae".

## Aspecto base de la pelota y clon de Synchro identico (2026-12-02)

### Pelota
- El aspecto visual del Spin Serve (halo amarillo compacto, estela fina y tres puntos giratorios) pasa a ser el estilo base de la pelota: `SpinServeEffect` se actualiza siempre, con o sin habilidades activas.
- La textura `neon-ball`, el cuerpo fisico y la estela por defecto quedan intactos; no se hornea ningun aura extra en la textura.
- La curvatura fisica del Spin Serve sigue aplicandose solo cuando la paleta amarilla esta activa y hay saque.

### Clon de Synchro
- El clon usa el mismo cuerpo blanco que la paleta real (`neon-paddle-p1`) y el mismo `PaddleKiAura` amarillo, con glow y chispas.
- Se elimino la textura propia del clon con cuerpo amarillo y padding distinto; ahora comparte tamano, forma y aura con la paleta real.
- El aura del clon se actualiza en `spawn` y en cada `follow` con el delta del frame; `clear` la oculta y `expire` la desvanece.
- En cada inicio de contador (3,2,1), el clon vuelve a su posicion inicial central, igual que las paletas reales.

## Spin Serve: activacion tras tocar pared (2026-12-02)

### Cambio solicitado
- El Spin Serve ya no empieza a curvar inmediatamente al golpear la paleta amarilla durante el saque.
- El saque sale con su angulo oblicuo, pero la curva queda armada y solo se activa cuando la pelota toca una pared por primera vez.
- Tras ese contacto, la bola genera la curva del Spin Serve en lugar de seguir su trayectoria normal sin efecto.

### Implementacion
- `src/game/logic/yellow-abilities.ts`: nuevo estado `spinArmed`; `armSpin()` arma la curva, `activateArmedSpin()` la activa al tocar pared, y `endSpin()` limpia ambos estados.
- `src/game/scenes/game/yellow-controller.ts`: `beginSpinServe()` arma el spin en lugar de iniciarlo.
- `src/game/scenes/game/ball-physics.ts`: `updateWalls()` activa el spin armado al rebotar en pared superior/inferior; cualquier golpe de paleta cancela spin activo o armado.

### Verificacion
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de produccion exitoso.

### Archivos modificados
- `src/game/effects/synchro-clone.ts`: cuerpo real + `PaddleKiAura('yellow')`; seguimiento con delta.
- `src/game/effects/paddle-aura.ts`: `fadeOut()` y reinicio de alpha en `clear()`.
- `src/game/scenes/game/yellow-controller.ts`: efecto visual de giro siempre activo y `follow(paddle, delta)`.

### Verificacion
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de produccion exitoso.
- Capturas Playwright: sin tecla O la pelota muestra halo/estela/puntos como antes solo ocurria con O; el clon queda con el mismo cuerpo y aura que la paleta real → ✅.
- Suite capture: 5/6 en concurrente por el timeout intermitente conocido de `match-modes`; reejecutado individualmente → ✅ 1/1.

## Paleta marron (2026-12-05)
- Skills: Disappearing Serve (saque: bola invisible 0.5s, sigue moviendo/colisionando), Tsubame Gaeshi (golpe normal si la bola va a pegar en pared DESPUES de cruzar el centro: al tocar pared sigue horizontal, sin rebote ni buff), Higuma Otoshi (si devuelve bola con efecto impreso: x2 velocidad y cancela efectos), Hakugei (golpe normal si no va a pegar en pared: avanza recto hasta cruzar el centro, curva a vertical, viaja al lado contrario y sale hacia el rival).
- Regla: ninguna habilidad marron se activa a la vez que otra.
- Activacion: tecla F en 1P, roster en 2P (auto-enable por skin).
- Archivos: src/game/logic/brown-abilities.ts, src/game/scenes/game/brown-controller.ts, hooks en ball-physics.ts/Game.ts/scene-api/match-controller/ability-controller.
- Pendiente: validar en gameplay (timing/feel de Hakugei y condicion exacta de 'no va a pegar en pared').

### Correcciones de gameplay (2026-12-05)
- Bug critico: `handlePaddleHit` terminaba Tsubame/Hakugei/Disappearing justo despues de iniciarlos. Se eliminaron esos `end*` inmediatos; ahora sobreviven hasta la pared/golpe correspondiente.
- Tsubame Gaeshi: al tocar pared pone `vy = 0` y ya no cuenta como rebote (`registerBounce` omitido), por lo que no da buff de velocidad.
- Hakugei: corregida la seleccion de pared (ahora curva hacia la pared OPUESTA a la direccion vertical original), el signo del primer rebote (sale hacia el lado contrario sin volver a chocar) y la salida final con angulo invertido. Se anade mezcla inicial para que se perciba como curva.
- Hakugei (tuning geometrico): simulado el recorrido para distintos angulos; con las proporciones anteriores la bola salia por el lado rival tras un solo rebote. Ajuste final: mezcla inicial 0.7 hacia vy 0.85, primer rebote 0.9 y salida 0.6 de la velocidad. Ahora completa los dos rebotes (pared opuesta -> lado contrario) y sale con signo vertical contrario en todos los angulos probados, antes de llegar a la paleta rival.
- Disappearing Serve: confirmado por el usuario que solo debe desaparecer la bola (y su estela/efectos), no la paleta. Se oculta bola + trail durante 0.5s al sacar y se restaura al terminar el timer o al primer golpe.
- Cualquier golpe de paleta que no sea del marron cancela Tsubame/Hakugei pendientes.
- Verificacion: `pnpm exec tsc --noEmit` ✅ y `pnpm run build-nolog` ✅.

### Ajuste de activacion por linea central (2026-12-05)
- Hakugei: se reemplazo la mezcla por una curva de rotacion a rapidez constante que empieza JUSTO DESPUES de cruzar la linea del centro (`x = GAME_WIDTH / 2`). Fases: recto hasta el centro -> giro visible de ~0.25s hacia la vertical -> viaje vertical al lado contrario -> al tocar pared sale hacia el rival con `vy = +-0.5 * velocidad`. Si por algun motivo golpea una pared antes del centro, se recalcula el lado objetivo y el rebote normal sigue.
- Tsubame Gaeshi: nueva condicion. Solo se arma si la X prevista del impacto contra la pared ya cruzo el centro en la direccion del golpe (`> 400` para P1, `< 400` para P2). Si la pared se golpea antes del centro, no hay Tsubame ni Hakugei (rebote normal). Se valida tambien en el momento real del contacto como defensa.
- `willHitWall` se mantiene para saber si habra pared; se anaden `predictWallImpactX` y `willHitWallAfterCenter`.
- Runtime verificado con Chrome CDP: Tsubame cancela antes del centro (`vy` no cambia) y desliza despues (`vy = 0`); Hakugei curva en x≈438 tras cruzar 400, se verticaliza en x≈483, rebota en pared y sale con `vx=433 / vy=250`.
- Verificacion: `pnpm exec tsc --noEmit` ✅ y `pnpm run build-nolog` ✅.

## Paleta gris: Eighth Consciousness (2026-12-06)

### Habilidad
- **Eighth Consciousness:** cada golpe del jugador gris invoca bolas fantasma (duplicados) que rebotan solo en las paredes superior/inferior. En cada golpe se generan **4 fantasmas** (4 + bola real = **5 bolas** en pantalla) hasta el tope de 5 fantasmas activos; si ya hay 5, recicla los de menor vida restante.
- **Boost pasivo +20%:** la paleta gris se mueve un 20% más rápido mientras la habilidad está habilitada.
- Los duplicados son **imágenes puras sin cuerpo físico**: no chocan con paletas, no anotan ni interfieren con la bola real. Viven **1.2 s** con desvanecido en el último tramo (400 ms).
- **Aspecto visual:** cada fantasma se dibuja igual que la bola real (misma textura `neon-ball`, tinte/escala/blend/alpha) y lleva la misma estela de 5 puntos (`BallTrail`-like). Sin aura extra: el usuario añadirá un detalle diferenciador después.
- **Diferenciación:** al golpear, la bola principal también cambia de ángulo (y los fantasmas salen con offsets distintos), de modo que las trayectorias se separan.

## Paleta dorada (`gold`): Entaku Shot + Star Bible (2026-12-06)

### Cambios realizados
- **Unificación `entaku` -> `gold`:** se eliminó la skin separada `entaku` (que tenía aura verdosa por `0xffa0` y no estaba en el roster de 14 slots de 2P) para que la paleta dorada original (`gold`) funcione igual en 1P y 2P con su aura dorada (`0xb45309 / 0xf59e0b / 0xfcd34d`).
- **Atajos en 1P (`Game.ts`):** `H` alterna la paleta morada (`Habu`) y `U` alterna la paleta dorada (`Entaku Shot`), corrigiendo el registro duplicado de `U`.
- **Entaku Shot (`src/game/logic/entaku-shot.ts`, `src/game/scenes/game/entaku-controller.ts`):** se arma en cada golpe de peloteo (no saque), sin límite de 1 vez por punto; se activa al rebotar en la pared superior o inferior **habiendo pasado al menos la mitad de la cancha** (`s.ball.x >= GAME_WIDTH / 2` para P1 / `<= GAME_WIDTH / 2` para P2), describiendo bucles estilo Habu con estela dorada/naranja (`ABILITIES.GOLD`). Sincroniza `body.updateFromGameObject()` y valida dirección entrante en pared para evitar auto-cancelación inmediata.
- **Star Bible:** `+20%` pasivo de velocidad de paleta en `InputController` y `+30%` de velocidad en tiros de la paleta dorada en `EntakuController.onPaddleHit`.

### Verificación
- `pnpm exec tsc --noEmit` ✅.
- `pnpm run build-nolog` ✅.
- Playwright + Chrome: `H` activa `purple`, `U` activa `gold` con aura dorada idéntica a 2P; velocidad de paleta `-607.2` (+20%); rebote antes de mitad (`x=148.2`) no activa Entaku, y al cruzar mitad y rebotar (`x=722`) sí activa los bucles; segundo tiro en el mismo punto (`x=552.8`) vuelve a armarse y activarse; 2P local auto-habilita `gold` para P1; 0 errores ✅.

## Paleta gris: Eighth Consciousness (2026-12-06)
- Activación: tecla **J** en 1P (alterna la paleta gris de P1), roster en 2P (auto-habilitado por skin en modo local).

### Archivos
- `src/game/config/abilities.ts`: bloque `ABILITIES.GRAY` (boost, tope, vida, desvanecido, dispersión, tinte).
- `src/game/logic/gray-abilities.ts`: `GrayAbilitiesManager` (habilitación/dueño, reset de ronda), mismo patrón que `BrownAbilitiesManager`.
- `src/game/effects/eighth-consciousness.ts`: `EighthConsciousnessEffect` (pool de hasta 5 fantasmas, movimiento, rebote superior/inferior, desvanecido).
- `src/game/scenes/game/gray-controller.ts`: `GrayController` (spawn en golpe, update, clear/reset/destroy).
- Wiring: `Game.ts` (init/create/update/keys/shutdown/restart/menu), `scene-api.ts`, `ball-physics.ts` (`handlePaddleHit`), `input-controller.ts` (boost +20%), `match-controller.ts` (reset en countdown y al anotar), `ability-controller.ts` (caso gris, atajo G, `clearAllP1Abilities`).

### Verificación
- `pnpm exec tsc --noEmit` ✅.
- `pnpm run build-nolog` ✅.
- Runtime con Chrome CDP: sin gris no hay fantasmas; con gris el golpe invoca 2, tres golpes tope 5, se mueven/rebotan, expiran a los ~1.2 s y al desactivar se limpian. Boost de paleta medido `-607` (= `-506 × 1.2`) ✅.
- 2P local: `gray/white` auto-habilita a P1 y `white/gray` a P2 ✅.
- Ajuste visual (2026-12-06): runtime CDP confirma que la bola principal cambia de ángulo al golpe (`(320,40) -> (495,-71)`) y los fantasmas heredan tinte/blend/escala de la bola real + estela propia (3 puntos) ✅.
- Captura de gameplay con fantasmas activos revisada ✅.
- Ajuste 5 bolas idénticas + desaparición en paleta (2026-12-06): cada fantasma incluye `SpinServeEffect` (halo, estela amarilla y puntos giratorios) con `setAlpha` sincronizado para verse idéntico a la bola real; en `EighthConsciousnessEffect.update` y `BallPhysics.handlePaddleHit`, cualquier colisión de la bola real o de una bola fantasma con la paleta limpia de inmediato todas las bolas fantasma (`clear()`). Verificado visualmente y por colisión en Playwright + Chrome (`activeGhosts: 4 -> 0` tanto en golpe real como en colisión fantasma-paleta) ✅.
