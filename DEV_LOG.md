# DEV LOG — Pong Neon Arcade Remodel

## Fecha de inicio: 2026-11-06
## Actualización: 2026-11-27 — Mejora de pelota in-game (anti-lag), pelota y paletas del menú, y velocidad de paletas

## Estado actual
- **TypeScript:** ✅ Compila sin errores (`npx tsc --noEmit`)
- **Build de producción:** ✅ Exitoso (`pnpm run build-nolog`)
- **Playwright:** ✅ Tests y capturas ejecutándose sin errores

---

## Mejoras de Jugabilidad y Animación del Menú Principal (2026-11-27)

### 1. Pelota In-Game con Renderizado Multicapa Anti-Lag
- **Textura `neon-ball`:** Se rediseñó la generación de textura en `src/game/ui/neon.ts` con 3 capas:
  - Halo exterior difuso (7% alpha).
  - Glow suave medio (18% alpha).
  - Core blanco sólido de alta nitidez + destello interior.
- **Resultado:** Elimina la sensación visual de "salto/lag" a altas velocidades manteniendo la estética retro arcade.

### 2. Aumento de Velocidad de Paletas (+15%)
- En `src/game/config/gameplay.ts`, `PLAYER_SPEED` sube de `440` a `506 px/s` (+15%).
- Mayor reactividad y agilidad para el control de ambas paletas.

### 3. Pelota Decorativa y Paletas Activas en el Menú Principal
- **Textura unificada:** El menú principal ahora utiliza la textura oficial `neon-ball` directamente sobre un `Phaser.GameObjects.Image` de Phaser.
- **Rastro histórico fluido:** Se reemplazó el cálculo de proyección matemática por un historial de posiciones en cascada con 5 estelas decrecientes. Cero clipping o saltos al rebotar.
- **Paletas decorativas con seguimiento suave:** Las paletas laterales izquierda y derecha ahora tienen un seguimiento cinemático suave sobre el eje Y para interceptar la pelota en cada rebote (`minX: 67`, `maxX: 733`). Se eliminó cualquier rebote en el aire o conflicto de coordenadas.
- **Fix `ReferenceError: Phaser is not defined`:** Se importó explícitamente `Math as PhaserMath` de `phaser` en `MainMenu.ts` para las funciones `Clamp` y `Linear`, evitando caídas del bucle de juego.

### 4. Optimización de Rendimiento y Eliminación de Sobrecarga en Gameplay
- **Aura de Paletas (`src/game/effects/paddle-aura.ts`):**
  - El resplandor concéntrico ahora se pre-renderiza una sola vez en texturas cacheadas (`aura-bloom-white`, `aura-bloom-green`, `aura-bloom-cyan`) en lugar de triangular `fillRoundedRect` 6 veces por frame.
  - Las chispas reciclan sus objetos en memoria (`resetSpark`) eliminando asignaciones/GC por frame y reduciendo los draw calls por frame.
- **Cristales de Hielo (`src/game/effects/world-of-ice.ts`):**
  - Las 4 variantes pixel-art se pre-renderizan una única vez en texturas (`ice-crystal-0`..`3`) y se muestran mediante 3 sprites GPU, eliminando ~75 trazados de polígonos por frame.
  - Se añadieron banderas `shatterDirty` y `freezeDirty` para evitar llamadas redundantes a `Graphics.clear()` cuando no hay efectos activos.
- **Tannhäuser Serve (`src/game/effects/tannhauser-serve.ts`):**
  - El carril recto ahora usa `lineBetween` directo (1 segmento) en lugar de un bucle de 24 segmentos por línea.
- **Partículas y Rastro de Bola (`src/game/effects/ball-trail.ts`, `src/game/particles.ts`, `src/game/scenes/Game.ts`, `src/game/scenes/MainMenu.ts`):**
  - Se detectó que `createEmitter()` fue eliminado en Phaser 4, lo que impedía inicializar el rastro y las chispas in-game.
  - Se creó el helper compartido `BallTrail` (5 estelas de `neon-ball` con historial en cascada) usado tanto en `MainMenu.ts` como en `Game.ts`, logrando la misma fluidez visual sin saltos ni asignaciones por frame.
  - Se actualizó `createSparkEmitter` en `particles.ts` a la API nativa de Phaser 4 (`scene.add.particles(0, 0, 'particle-spark', ...)`).

### 5. Unificación de Paletas del Menú con Diseño In-Game y Colores Vivos (Neon Arcade)
- **Eliminación de paletas duplicadas en `MainMenu.ts`:** Se eliminaron las paletas de vista previa adicionales (`p1PreviewPaddle`, `p2PreviewPaddle`) y los textos de descripción de habilidades (`p1AbilityHintText`, `p2AbilityHintText`) de la pantalla de selección de paletas.
- **Paletas decorativas unificadas:** Ahora solo existen las 2 paletas laterales (`decoPaddleLeft` y `decoPaddleRight`) usando las texturas in-game con su aura `PaddleKiAura` (`decoAuraLeft`, `decoAuraRight`).
- **Colores más vivos y luminosos:**
  - Se crearon texturas dinámicas dedicadas para cada estilo: `neon-paddle-white`, `neon-paddle-green` y `neon-paddle-cyan` en `neon.ts`.
  - Cada textura combina halo exterior multicapa de alta saturación neón (`0x00ff66`, `0x00d5ff`, `0x99ccff`), borde perimetral de acento vibrante y núcleo interior blanco ultra-brillante (estilo tubo de neón arcade).
  - En `paddle-aura.ts`, se intensificaron los colores y factores alfa del resplandor de Ki (`0x00ff66`, `0x00d5ff`, `0x99ccff`) y las chispas energéticas ahora renderizan doble núcleo brillante.
  - Al cambiar de estilo en `paddleSelect`, las paletas del menú y de la partida cambian dinámicamente tanto su textura como su aura sin verse pálidas ni deslavadas.

---

## Nuevas Funcionalidades: 2 Players Match Types, Selección de Paletas y Habilidades

### 1. Eliminación de textos de trucos T y K de la UI (HUD limpio)
- **Cambio:** Se eliminó por completo el texto `T: TEZUKA   K: ICE` del HUD inferior en todas las pantallas de juego. La línea inferior ahora muestra limpiamente `F: FULLSCREEN   P: PAUSE`.
- **Easter Egg en 1 Player (VS CPU):** Las teclas `T` y `K` se conservan exclusivamente en modo 1 Jugador como un secreto no documentado en pantalla:
  - Presionar `T` activa/desactiva la **Tezuka Zone** (y activa el aura verde en la paleta del jugador 1).
  - Presionar `K` activa/desactiva las **Habilidades de Hielo** (y activa el aura celeste con cristales).
  - No altera ni ensucia el HUD con textos de estado.
- **Modo 2 Players:** Las teclas `T` y `K` están totalmente desvinculadas para garantizar un juego competitivo limpio y justo.

### 2. Submenú de Modos de Juego para 2 Jugadores
Al pulsar `2 PLAYERS` en el menú principal, se despliega un submenú para elegir el tipo de partido:
1. **CLASSIC (1 MIN):** Partida estándar con reloj regresivo de 60 segundos; gana quien tenga más puntos o muerte súbita ante empate.
2. **BEST OF 3:** El primero en anotar 3 puntos gana el partido.
3. **TENNIS (FIRST TO 6):** Aplica las reglas del tenis. Gana el primero en llegar a 6 puntos con una diferencia mínima de 2 puntos (ej. 6-5 continúa a 7-5, con estados `DEUCE`, `ADVANTAGE P1 / P2`, `SET POINT`).
4. **BACK:** Regresa al menú principal.

### 3. Selección Simultánea de Paletas con Estilo Ki Aura (Tezuka Zone Style)
Tras seleccionar el modo de juego, se presenta una pantalla de selección simultánea de paletas para ambos jugadores:
- **Selección en Simultáneo:**
  - **Jugador 1 (Izquierda):** Se desplaza con teclas `W` y `S` (o click directo en PC) y confirma con `D` o barra de `ESPACIO` (`A` para desconfirmar).
  - **Jugador 2 (Derecha):** Se desplaza con teclas `↑` y `↓` (o click directo en PC) y confirma con `ENTER` o flecha derecha `→` (flecha izquierda `←` para desconfirmar).
- **Regla de Exclusividad Obligatoria:** Ambos jugadores deben elegir paletas distintas. Si ambos seleccionan el mismo color e intentan confirmar a la vez, el sistema emite un aviso sonoro y visual (`CANNOT CHOOSE THE SAME PADDLE STYLE!`) evitando iniciar hasta que tengan paletas diferentes.
- **Tipos de Paleta y Habilidades:**
  - **BLANCA (PURE RETRO):** Sin habilidades especiales. Paleta clásica retro sin poderes sobrenaturales.
  - **VERDE (TEZUKA ZONE & PHANTOM):** Aura Ki verde esmeralda. Incluye la curvatura y succión de Tezuka Zone y el desvío exterior de Tezuka Phantom.
  - **CELESTE (TANNHAUSER & WORLD OF ICE):** Aura Ki celeste / cian helado. Incluye el saque rasante Tannhäuser Serve y los pilares de hielo del World of Ice que congelan al adversario si se rompen.
- **Vistas Previas Independientes:** Cada jugador cuenta con su propia paleta animada interactiva con el shader/partículas de Ki Aura (`PaddleKiAura`) en tiempo real a los lados de la pantalla.

### 4. Rediseño y Mecánicas de Cristales de Hielo (World of Ice)
- **Eliminación del Halo:** Se suprimió completamente el círculo/halo celeste plano que rodeaba los cristales.
- **Orientación:** Todas las cabezas y aristas de los cristales apuntan hacia arriba en posición vertical natural de formación mineral (entre -4° y +4° de inclinación estética).
- **Tamaño Proporcional y Facilidad de Impacto:** Se aumentó el radio de colisión (`CRYSTAL_RADIUS: 18px`) y la escala visual (~70%) para que sea intuitivo y satisfactorio acertarles con la bola sin verse desproporcionados.
- **Reducción de Cantidad:** Se redujo la cantidad de cristales activos simultáneos en cancha de 4 a 3 (`CRYSTAL_COUNT: 3`).
- **Rotura Total y Reaparición a los 2 Segundos:** Cuando la bola golpea uno cualquiera de los cristales, **todos los cristales en la cancha estallan simultáneamente** y el campo permanece despejado durante 2 segundos (`RESPAWN_DELAY_MS: 2000`) antes de que broten los nuevos 3 cristales.
- **Sonido Oficial `Ice crush.wav`:** Se incorporó el efecto de sonido real `Ice crush.wav` (cargado como `ice_crush` en el Preloader) que se reproduce al romper los cristales.
- **Animación Dinámica de Ruptura (Shatter):** Cada cristal roto genera una onda expansiva de escarcha junto a 10 esquirlas poligonales rotando a distintas velocidades con gravedad y desvanecimiento progresivo.
- **Fix del Bug de Congelado de Paleta:** Se corrigió el problema por el cual el bloque de hielo permanecía visible después de que la paleta se descongelaba. Ahora `clearFreezeBlock()` limpia el canvas de congelación en el momento exacto en que termina el temporizador o la habilidad se inactiva.
- **Sin Negación de Habilidades Enemigas:** El efecto de congelación de la paleta celeste ahora únicamente inmoviliza físicamente la paleta rival durante el tiempo establecido (`FREEZE_DURATION_MS`), **sin cancelar ni anular los efectos o habilidades activas de la paleta enemiga** (por ejemplo, la Tezuka Zone y Phantom continúan activas en la paleta verde aunque esté congelada).

### 5. Controles Táctiles en Móviles para Selección Simultánea
- **Cambio dinámico de flechas:** Al entrar a la pantalla de selección simultánea de paletas en dispositivos móviles/tablets, el D-Pad estándar se oculta automáticamente y se despliega una interfaz táctil dedicada:
  - **Lado Izquierdo (P1):** Botón arriba (`▲`), botón abajo (`▼`) y botón de confirmación `READY` (cian neón).
  - **Lado Derecho (P2):** Botón arriba (`▲`), botón abajo (`▼`) y botón de confirmación `READY` (magenta neón).
  - **Botón `X` superior derecho:** Permite volver al selector de tipo de partido en cualquier momento.
  - Al pulsar `READY`, el botón cambia a color verde con el texto `READY!`. Al cambiar a otros menús o empezar la partida, se restauran limpiamente los controles habituales.

### 6. Fix: Pantalla Completa en PC con tecla F
- **Problema:** En PC de escritorio, al presionar la tecla `F` no alternaba correctamente la pantalla completa o fallaba en ciertos navegadores debido a la falta de un `fullscreenTarget` explícito en la configuración del Scale Manager de Phaser, y a la duplicación de escuchadores de eventos al transicionar entre escenas.
- **Solución:**
  - En `src/game/main.ts`, se configuró explícitamente `scale.fullscreenTarget: 'app'`, garantizando que el contenedor principal `#app` sea el objetivo a pantalla completa sin crear divs dinámicos huérfanos.
  - En `src/game/ui/neon.ts`, se limpiaron listeners previos (`scene.input.keyboard.off('keydown-F')`) antes de registrar, y se implementó `toggleGameFullscreen()` con sincronización dual bidireccional entre `scene.scale.isFullscreen`, `document.fullscreenElement` y fallback nativo a la API de Fullscreen del DOM (`requestFullscreen` / `exitFullscreen`).

---

## Corrección de Bugs Recientes (UX Móvil / Tablets)

### 1. Fix: Flechas in-game desaparecían al pulsar CONTINUE en el menú de pausa
- **Problema reportado:** Al pulsar pausa durante la partida, los controles cambiaban a la sección de navegación (D-Pad + acciones). Sin embargo, al confirmar la opción "CONTINUE", las flechas in-game no volvían a aparecer y el juego quedaba injugable.
- **Causa raíz:** En `src/game/scenes/Game.ts`, `onContinue` llamaba a `this.hidePauseMenu()`, el cual únicamente ejecutaba `this.isPaused = false`, `pauseMenu.hide()` y `physics.world.resume()`, sin invocar `hideNavigationControls()` ni `showTouchControls()`.
- **Solución:**
  - `onContinue` ahora invoca explícitamente `this.resumeGame()`.
  - En `this.resumeGame()`, se llama a `hideNavigationControls()` y `showTouchControls()`, garantizando la reaparición instantánea de las flechas táctiles de juego.
  - `hidePauseMenu()` también se blindó llamando a `hideNavigationControls()` y `showTouchControls()`.
  - `togglePause()` ahora canaliza siempre a través de `pauseGame()` y `resumeGame()`.

### 2. Fix: Pantalla completa y prevención de descuadre hacia abajo al girar de vertical a horizontal
- **Problema reportado:** Al rotar el dispositivo de vertical a horizontal, el contenido de la página se descuadraba hacia abajo debido a la barra de direcciones del navegador móvil y la falta de pantalla completa automática.
- **Causa raíz:**
  - `public/style.css` tenía reglas en la media query horizontal que sobreescribían `#app` con `justify-content: flex-start; align-items: flex-start;` y `#game-container` con `100vh` rígido (que en móviles incluye la barra del navegador).
  - La transición de vertical a horizontal no solicitaba pantalla completa ni reseteaba el scroll del viewport (`window.scrollTo(0, 0)`).
- **Solución:**
  - En `src/game/ui/touch-controls.ts`, se implementó `triggerFullscreen()` con soporte seguro para `requestFullscreen`, `webkitRequestFullscreen`, reseteo de `window.scrollTo(0, 0)` y enlace al siguiente toque del usuario (`armFullscreenOnNextTouch()`) si el navegador requiere activación explícita.
  - En `applyOrientationLock()`, al pasar de `isLocked = true` a `isLocked = false`, se invoca inmediatamente `triggerFullscreen()`, se resetea el scroll a 0 y se despachan eventos de `resize` retardados para sincronizar el Scale Manager de Phaser.
  - En `public/style.css`, se aseguró que `html, body, #app` estén siempre anclados con `position: fixed; inset: 0; width: 100%; height: 100%; height: 100dvh; overflow: hidden; overscroll-behavior: none; touch-action: none;` y centrado flex absoluto (`justify-content: center; align-items: center;`).
  - En `index.html`, se actualizó el meta viewport a `width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover`.

### 3. Fix: Exclusión estricta de controles táctiles en PC (escritorio / laptop)
- **Problema reportado:** En la versión de PC con teclado y ratón aparecían los botones táctiles sobrepuestos (D-Pad, botones de acción y flechas in-game), cuando estos solo deben existir en móviles y tablets.
- **Causa raíz:** PCs con Windows y laptops/monitores con pantalla táctil reportan `navigator.maxTouchPoints > 0` y `'ontouchstart' in window`, lo que provocaba que la heurística anterior los clasificara erróneamente como dispositivos móviles táctiles.
- **Solución:**
  1. En `src/game/ui/touch-controls.ts`, `isTouchDevice()` ahora descarta explícitamente PCs de escritorio / laptops con ratón/trackpad (`pointer: fine` + `hover: hover`), reconociendo únicamente dispositivos móviles y tablets nativos (Android, iOS, iPadOS) o emulación explícita.
  2. Se agregó `syncDeviceBodyClass()` que aplica la clase `is-desktop-device` en PC y `is-mobile-device` en móviles/tablets.
  3. En `public/style.css`, se blindó con doble capa de protección: `body.is-desktop-device` y `@media (hover: hover) and (pointer: fine) and (not (pointer: coarse))` aplican `display: none !important; visibility: hidden !important; pointer-events: none !important;` sobre todos los overlays táctiles.
  4. En `MainMenu.ts`, `GameOver.ts` y `pause-menu.ts`, se habilitó la interacción con puntero/ratón (`setInteractive`) exclusivamente para dispositivos PC (`!isTouchDevice()`), permitiendo usar tanto teclado como ratón sin interferencias táctiles.
  5. Se añadió la suite automatizada `tests/desktop-no-touch-controls.spec.ts` validando la ausencia total de botones táctiles en PC.

### 4. Fix: Centrado simétrico exacto del Canvas y Pantalla Completa móvil garantizada
- **Problema reportado:** El juego se veía descuadrado (desplazado hacia abajo, recortando el borde inferior y textos como "PRESS ENTER TO START"). Además, en móviles la barra de URL del navegador tapaba el contenido y no entraba en pantalla completa.
- **Causa raíz:**
  1. `#app` y `#game-container` tenían `display: flex; justify-content: center; align-items: center;`. Al mismo tiempo, Phaser (`Scale.CENTER_BOTH`) calculaba márgenes en línea (`margin-top` y `margin-left`). En CSS, el contenedor flex ya centraba el canvas, y Phaser le añadía margen encima, desplazando el canvas un 50% extra hacia abajo y a la derecha ("descuadre").
  2. Los navegadores móviles bloquean `requestFullscreen()` fuera de eventos con gesto de usuario directo. Además, en PC no debe forzarse pantalla completa automáticamente.
- **Solución:**
  1. En `public/style.css`, se añadió `#game-container canvas { margin: 0 !important; }`. Con esto, Flexbox centra el canvas con precisión matemática absoluta en ambos ejes (márgenes simétricos comprobados: top 100 / bottom 100 en 800x800, left 160 / right 160 en 1280x720, left 162 / right 162 en 844x390).
  2. En `src/game/ui/touch-controls.ts`, `triggerFullscreen()` se restringió estrictamente a `isTouchDevice()` (NUNCA se activa en PC).
  3. Se añadió `ensureMobileFullscreen()`, que se ejecuta al primer toque táctil de cualquier botón móvil (D-pad, flechas in-game, pausa, canvas), aprovechando el evento táctil de usuario confiable para que el navegador móvil active pantalla completa sin bloqueo.
  4. Se añadió el botón flotante `#fullscreen-btn-mobile` retro en la esquina superior izquierda (solo visible en móviles y tablets) para alternar pantalla completa manualmente en cualquier momento.
  5. Se agregaron meta tags PWA para pantalla completa (`apple-mobile-web-app-capable`, `mobile-web-app-capable`).

## Cambios implementados

### 1. src/game/ui/touch-controls.ts (NUEVO)
Lógica completa de UX móvil:
- Detección robusta de dispositivo táctil (`isTouchDevice()`): pointer: coarse, maxTouchPoints, ontouchstart, userAgent
- Overlay de bloqueo en vertical (portrait + táctil): pausa el juego, se reanuda al girar a horizontal
- Zonas táctiles en pantalla (mitad izquierda P1, mitad derecha P2)
- Botón de pausa flotante en esquina superior derecha
- Manejo de touchstart/touchend/touchcancel con preventDefault() y { passive: false }

### 2. src/game/ui/player-controls.ts (MODIFICADO)
- Agregado tipo `TouchInput` y función `combineInputs()` para combinar teclado + táctil
- Lógica original sin cambios

### 3. src/game/scenes/Game.ts (MODIFICADO)
- Métodos públicos: `pauseGame()`, `resumeGame()`, `setTouchInput(player, up, down)`
- Campo privado `touchInput` para estado de entrada táctil por jugador
- `update()` combina teclado + táctil vía `combineInputs()` antes de mover paletas
- Integración de touch-controls en `create()`
- Mostrar/ocultar controles táctiles en pausa, Game Over, reinicio y menú

### 4. index.html (MODIFICADO)
- Overlay de orientación vertical (SVG teléfono girando, texto "Gira tu dispositivo")
- Zona táctil izquierda (flechas SVG cian #00f2ff)
- Zona táctil derecha (flechas SVG magenta #ff00ff)
- Botón de pausa flotante (SVG dos barras verticales, 56×56px)

### 5. public/style.css (MODIFICADO)
- Estilos overlay bloqueo vertical (z-index 3000)
- Estilos zonas táctiles (z-index 200, touch-action: none, opacidad 0.35→0.6)
- Estilos botón pausa flotante (56×56px, border-radius 50%, glow neón)
- Canvas ocupa 100% en móvil horizontal (max-width/max-height 100%, object-fit: contain)
- canvas tiene touch-action: none

## Reglas respetadas
- CERO cambios a lógica de física (court.ts), colisiones, partículas, Tezuka Zone o game loop
- Los controles táctiles solo se activan en dispositivos con `isTouchDevice() == true`
- Escritorio permanece exactamente igual (sin zonas táctiles, sin overlay vertical)
- Botón de pausa ≥ 44×44px (56×56px implementado)

## Cómo probar manualmente
1. `pnpm dev` o `npx vite --config vite/config.dev.mjs` (puerto 8080)
2. Abrir http://localhost:8080 en navegador desktop → verificar que no hay zonas táctiles
3. Abrir en Chrome DevTools con emulación móvil (iPhone 12, 390×844, pointer: coarse)
4. Modo vertical: verificar overlay "Gira tu dispositivo" y juego pausado
5. Modo horizontal (844×390): verificar overlay oculto, zonas táctiles visibles, botón pausa arriba derecha
6. Tocar flecha superior izquierda → paleta P1 sube; tocar flecha inferior derecha → paleta P2 baja
7. Verificar que no hay scroll horizontal (body.scrollWidth <= viewport.width)

## Archivos modificados/creados
- src/game/ui/touch-controls.ts (NUEVO)
- src/game/ui/player-controls.ts (MODIFICADO)
- src/game/scenes/Game.ts (MODIFICADO)
- index.html (MODIFICADO)
- public/style.css (MODIFICADO)
- tests/e2e-touch.spec.ts (NUEVO - pruebas Playwright)
- DEV_LOG.md (NUEVO - este archivo)

## Resolución conflicto teclado vs móvil (2026-11-07)

### Problemas detectados en capturas móviles

1. **KEYBOARD REQUIRED bloqueaba el juego en móvil**: `src/main.ts` mostraba `#mobile-warning` cuando `isMobileDevice()` era true y esperaba clic en "CONTINUE ANYWAY" antes de iniciar Phaser. Ahora se salta la validación en táctil: `#mobile-warning` se oculta y el juego arranca directamente (los controles propios ya existen).
2. **Canvas con letterboxing en horizontal**: `#game-container` y `#app` usaban flex centrado, dejando márgenes. Ahora en landscape (`max-width: 844px`) `#app` usa `justify-content: flex-start` y `#game-container` + canvas ocupan `100vw`/`100vh` sin márgenes.
3. **Overlays DOM tapados por canvas**: z-indexes bajos (touch-zone 200, pause-btn 200, orientation-lock 3000). Ahora touch-zone y pause-btn = 9998, orientation-lock = 9999. También se quitó la clase `hidden` de `index.html` en `#touch-zone-left`, `#touch-zone-right` y `#pause-btn-mobile` para que el `style.display` inyectado por `touch-controls.ts` funcione sin que `hidden` (`display: none !important`) lo sobreescriba.

### Cambios de hoy
- src/main.ts: salto del aviso KEYBOARD REQUIRED en dispositivos táctiles
- index.html: quitada clase `hidden` de zonas táctiles y botón pausa
- public/style.css: media query landscape a 100vw/100vh; z-index elevados (9998/9999); app align flex-start

### Verificación
- `pnpm build` → ✅ exitoso
- Captura móvil landscape 844×390 generada en `test-screenshots/mobile-landscape-running.png`: juego corriendo, "1 PLAYER" iniciado, paletas visibles, flechas cian/magenta superpuestas, sin KEYBOARD REQUIRED ni overlay de orientación, sin scroll horizontal

## Rediseño Retro Arcade para Móviles y Tablets (2026-11-09)

### Cambios realizados:
1. **Sección de navegación táctil completa (`#touch-nav-overlay`)**:
   - D-Pad direccional en la esquina inferior izquierda con 4 flechas de triángulo SVG transparentes con reborde (arriba, abajo, izquierda, derecha).
   - Botones de acción en la esquina inferior derecha sin palabras/texto: icono `✕` para volver/cancelar e icono `▶` para confirmar/seleccionar.
   - Conectado a `MainMenu`, `GameOver` y `PauseMenu` para una navegación completa sin teclado en móviles y tablets.
2. **Pares de flechas in-game para cada jugador**:
   - Jugador 1 (lado izquierdo): par de flechas de triángulo transparentes con reborde (arriba y abajo).
   - Jugador 2 (lado derecho): par de flechas de triángulo transparentes con reborde (arriba y abajo).
   - Botón de pausa en esquina superior derecha con icono retro de dos barras verticales.
3. **Estética Retro Arcade**:
   - Eliminado el efecto neón futurista/glow borroso en los controles.
   - Paleta de alto contraste en gris/blanco sobre fondo oscuro translúcido (`rgba(30, 30, 36, 0.75)` y bordes sólidos de 3px), dándoles excelente visibilidad tanto en menús como durante la partida rápida.
   - Cero palabras escritas en los botones de acción (sustituidas por símbolos gráficos puros).
4. **Soporte Tablet y Móvil**:
   - Media queries adaptadas tanto para pantallas compactas de móvil como para tablets tipo iPad (1024×768 / iPad Pro).
   - Sin scrollbars horizontales ni pérdida de proporción de aspecto.
5. **Verificación automatizada con Playwright**:
   - Bloqueo vertical 390×844: ✅ overlay "Gira tu dispositivo".
   - Navegación e In-Game 844×390: ✅ D-Pad en menú, pares de flechas in-game con triángulos transparentes y pausa funcional.
   - Tablet 1024×768: ✅ escala óptima sin scrollbars.

## Ajustes de Espaciado, Tamaño de Botones y Centrado de Pausa (2026-11-09)

### Cambios aplicados:
1. **Ancho de flechas adaptado a la zona negra lateral (`--black-zone-w`)**:
   - Las flechas in-game (`.touch-arrow-btn`) ahora usan `width: calc(100% - 16px)` dentro de `.touch-zone--left` y `.touch-zone--right`, ocupando casi todo el ancho de las franjas negras laterales (pillarbox) sin invadir el campo de juego.
   - La altura permanece compacta (`76px`) para que el cambio sea exclusivamente de ancho.
2. **Espaciado amplio entre flechas in-game**:
   - `gap: 48px` entre la flecha superior e inferior de cada lado para evitar toques accidentales y mejorar la ergonomía.
3. **Botones de acción idénticos en tamaño**:
   - Los botones de jugar (`▶`) y cerrar (`✕`) ahora tienen exactamente el mismo tamaño (`58×58px` en móvil, `64×64px` en tablet, `50×50px` en compactos).
4. **Manejo exclusivo por botones (sin táctil en el canvas/zonas vacías)**:
   - Eliminados los listeners táctiles de la zona completa en `touch-controls.ts`; ahora solo los elementos de botón capturan eventos (`pointer-events: none` en la zona, `pointer-events: auto` en los botones).
   - Eliminadas las llamadas `setInteractive()` del canvas en `MainMenu.ts`, `GameOver.ts` y `pause-menu.ts`. El control en pantalla se realiza 100% a través de los botones físicos virtuales y el teclado.
5. **Menú de pausa perfectamente centrado**:
   - `src/game/ui/pause-menu.ts`: panel reubicado exactamente en `(400, 300)` con dimensiones `480×360`. Título, botones (`Y=248, 314, 380`) y texto de ayuda (`Y=445`) centrados simétricamente en el eje vertical y horizontal.

### Verificación:
- TypeScript: ✅ `npx tsc --noEmit` compilación limpia sin errores.
- Build de producción: ✅ `pnpm build-nolog` exitoso.
- Playwright tests: ✅ 3/3 pasados en móvil portrait, móvil landscape y tablet landscape.

## Tezuka Zone: Ciclón Anime (Prince of Tennis) y Succión Curva al Centro (2026-11-11)

### 1. Animación Visual del Ciclón (Tezuka Cyclone Vortex)
- **Inspiración:** Referencia oficial de *The Prince of Tennis* (Kunimitsu Tezuka ejecutando la Tezuka Zone rodeado de un tifón/ciclón arremolinado en perspectiva).
- **Módulo:** `src/game/effects/tezuka-cyclone.ts` (`TezukaCycloneEffect`).
- **Detalles visuales:**
  - **Brazos espirales de viento:** 3 brazos de ciclón curvados que rotan alrededor del centro de la paleta. Tienen una cresta blanca pura concentrada y un halo difuso en cian neón con grosor decreciente en las puntas (ribbon taper).
  - **Anillos orbitales elípticos:** 4 anillos concéntricos con ráfagas de aire segmentadas en perspectiva (ratio de aspecto 0.68) que orbitan el centro.
  - **Aceleración dinámica del giro:** La velocidad angular del ciclón se incrementa de forma continua conforme la pelota se acerca a la paleta (de ~3.5 rad/s en el borde exterior hasta ~18.5 rad/s en el centro), generando un clímax cinético dramático.
  - **Ojo de la tormenta:** Núcleo pulsante elíptico de energía blanca y cian centrado en la cara de la paleta, con halo neón delimitador.
  - **Corrientes de succión hacia la pelota:** Líneas de viento curvadas (curva cuadrática) que conectan la pelota con el ojo de la paleta.
  - **Mini-vórtice en la pelota:** Doble remolino de espirales de aire rotando alrededor de la pelota mientras está atrapada en el radio.
  - **Onda expansiva de entrada:** Pulso elíptico inicial al entrar la pelota al radio de influencia.

### 2. Física y Trayectoria: Viraje Inmediato y Aumento de Efecto al Centro
- **Archivo:** `src/game/logic/tezuka-zone.ts` (`applyZoneEffect`).
- **Comportamiento físico:**
  - **Viraje inmediato al entrar:** En lugar de una fórmula cuadrática que anulaba el giro al borde (`proximity² ≈ 0`), ahora se aplica una tasa base de giro (`5.0 rad/s`) desde el momento exacto en que la pelota cruza el radio de influencia (`influenceWidth = 280px`). La pelota comienza a corregir su dirección hacia el centro de la paleta (`paddle.y`) sin demora.
  - **Incremento no lineal del efecto:** La fuerza de succión y curvatura escala progresivamente conforme se acerca a la paleta (`steerRate = 5.0 + 24.0 * proximity^1.3`), provocando que la curvatura y el efecto ("spin/succión") sean más pronunciados y violentos a medida que la pelota se aproxima al centro de la paleta.
  - **Conservación estricta de energía escalar:** La rapidez total de la pelota (`hypot(vx, vy)`) se mantiene intacta en cada frame, evitando aceleraciones o frenadas artificiales.
  - **Seguimiento dinámico:** Al calcular la velocidad vertical ideal hacia `paddle.y` en tiempo real, si el jugador mueve la paleta arriba o abajo, la trayectoria de la pelota se ajusta dinámicamente curvándose hacia la nueva posición del centro de la paleta.

### 3. Verificación y Calidad
- **TypeScript:** ✅ `npx tsc --noEmit` compilación 100% limpia.
- **Build de producción:** ✅ `pnpm build-nolog` exitoso (código 0).
- **Playwright Test Suite:** ✅ Todas las suites pasando (PC, Móvil vertical/horizontal, Tablet, y suite dedicada `tests/tezuka-zone.spec.ts`).

## Ajuste: No cancelación de Tezuka Zone al activar Phantom y Aura Amarilla en la Paleta (2026-11-11)

### 1. No cancelación de Tezuka Zone por activación de Phantom
- **Problema corregido:** En `registerWallHit()`, al tocar la pared y activar la Tezuka Phantom, se ponía `zoneActive = false`, cancelando abruptamente el ciclón y la succión de la Tezuka Zone en pleno juego.
- **Solución:** En `src/game/logic/tezuka-zone.ts`, `registerWallHit()` ahora activa `phantomActive = true` sin cancelar `zoneActive = false`. Ambas habilidades conviven y la Tezuka Zone continúa atrayendo la pelota cuando viaja hacia la paleta.

### 2. Cero cambios de color en la paleta y Aura de Ki Amarilla Anime (Super Saiyan Flame)
- **Problema corregido:** La paleta se teñía de colores y el aura anterior era un óvalo simple que además quedaba en capa incorrecta.
- **Solución implementada:**
  - Se creó el módulo `src/game/effects/paddle-aura.ts` (`PaddleKiAura`) inspirado en la referencia oficial subida por el usuario:
    - **Llamas de Ki ascendentes:** Múltiples lengüetas de fuego animadas mediante ondas senoidales que ascienden por ambos lados y extremos de la paleta blanca.
    - **Blend mode ADD incandescente:** Superposición aditiva de gradientes dorados, amarillos y núcleo blanco en la base de la llama.
    - **Resplandor / Bloom dorado envolvente:** 3 capas de resplandor suave que bañan el contorno de la paleta sin alterar su color blanco puro.
    - **Chispas y embers ascendentes:** Partículas doradas que brotan y suben flotando alrededor de la paleta.
    - **Capa y profundidad corregida (Depth 3):** Se posiciona por encima del fondo negro de la cancha (Depth 0) y directamente detrás de la paleta blanca (Depth 4), garantizando visibilidad total y un contraste espectacular.

## Optimización de Carga de Audio y Robustez de Tests (2026-11-12)

### 1. Preloader bloqueado por WAVs gigantes
- **Problema detectado:** Las capturas de Playwright mostraban el juego atascado en la pantalla `LOADING`. Aunque algunas suites "pasaban", el test de Tezuka Zone era un falso positivo: solo comprobaba que el canvas existía, no que el menú o la partida hubieran arrancado.
- **Causa raíz:** `Preloader` cargaba `menu_theme.wav` (30 MB, 172 s) y un `gameplay_theme.wav` (43 MB) sin usar. La decodificación de audio de Phaser se ejecuta antes de `create()`, por lo que el menú tardaba decenas de segundos (más aún con varios contextos de navegador en paralelo).
- **Solución:**
  - `menu_theme.wav` convertido a `menu_theme.mp3` (160 kbps) → **30 MB a 3,4 MB**.
  - `Neon Block Rush.mp3` renombrado a `gameplay_theme.mp3` (nombre coherente con la clave de Phaser) y recomprimido a 160 kbps → **6,5 MB a 5,8 MB**.
  - Los WAV originales se movieron a `assets-source/audio/music/` (fuera de `public/`) para conservarlos como fuente sin enviarlos al build.
  - `src/game/scenes/Preloader.ts` actualizado a las rutas `.mp3`.
- **Resultado:** `dist/` pasó de ~79 MB a **13,1 MB**; el menú aparece en pocos segundos incluso con tests en paralelo.

### 2. Tests endurecidos
- `tests/tezuka-zone.spec.ts`: ahora espera los eventos de consola `[Preloader] create -> iniciando MainMenu` y `[Game] create terminado` antes de simular teclas y capturar, eliminando el falso positivo del LOADING.
- `tests/desktop-no-touch-controls.spec.ts`: timeout elevado a 60 s para tolerar la decodificación inicial en CI.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ exitoso.
- `npx playwright test --config playwright.capture.config.ts` → ✅ **5/5 tests pasando** (PC, móvil vertical/horizontal, tablet y Tezuka Zone).
- Captura `test-screenshots/tezuka-zone-gameplay.png` → partida real con HUD `0:54`, aura de Ki dorada en la paleta y bola en juego.

## Rebote Tezuka Phantom reducido al 70% (2026-11-13)

### Comportamiento anterior
- `applyPhantomEffect()` empujaba la pelota verticalmente **+15 px/s en cada frame** durante todo el vuelo, alejándola del centro. Ese empuje continuo curvaba la trayectoria formando un arco alto (o un rebote con joroba) y podía frenar la bola.

### Comportamiento nuevo
- **El efecto ahora se aplica al rebote de pared**, no como una fuerza continua: al chocar contra la pared superior o inferior, el componente vertical del rebote se multiplica por `phantomReboundScale = 0.30` (**70% menos de ángulo**), y el componente horizontal se recalcula para que la **velocidad total se mantenga intacta**.
- **Sin deriva continua:** se eliminó `applyPhantomEffect()` y su empuje por frame, que era el que provocaba la joroba y los micro-rebotes contra la pared. Ahora la trayectoria sale plana y estable, como la tercera referencia.
- `shouldApplyPhantomBounce(side)` decide si el rebote debe aplanarse: cuando la Phantom ya está activa o cuando ese mismo rebote la va a activar (último golpeador del lado de la pared con Tezuka Zone activa).
- **Configuración centralizada** en `TezukaConfig`: solo `phantomReboundScale` (0.30 = 70% menos). Bajar el valor aplana aún más el rebote.

### Aura de la paleta (tecla T)
- Se eliminaron las **lengüetas de fuego amarillas** del interior del aura (`PaddleKiAura`).
- Se conservan intactos el **resplandor dorado (bloom)** alrededor de la paleta y las **chispas/embers** que ascienden.

### Archivos modificados
- `src/game/logic/tezuka-zone.ts`: eliminado `applyPhantomEffect()` y `phantomDrift`; añadidos `shouldApplyPhantomBounce()` y `getPhantomReboundScale()`.
- `src/game/scenes/Game.ts`: nuevo `resolveWallBounce()` que aplana el rebote Phantom conservando la rapidez escalar.
- `src/game/effects/paddle-aura.ts`: eliminadas las lengüetas de fuego amarillas; se conservan el resplandor dorado y las chispas.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.
- Simulación del rebote: con entradas de 15° a 60° la bola sale entre ~4.6° y ~18.6° y se mantiene dentro de los ~33 px más cercanos a la pared, sin salir disparada en diagonal.

## Aumento de velocidad de la bola (2026-11-13)

### Valores actualizados en `src/game/config/gameplay.ts`
- `BALL_BASE_SPEED`: **300 → 500 px/s** (velocidad inicial y de saque).
- `BALL_MAX_SPEED`: **600 → 800 px/s** (tope en partida normal).
- `SUDDEN_DEATH_MAX_SPEED`: **800 → 1000 px/s** (tope en muerte súbita).
- `BALL_SPEED_STEP` se mantiene en `24` y `BOUNCES_PER_SPEED_LEVEL` en `4`.

### Efectos derivados
- El límite físico de la bola (`BALL_MAX_SPEED * 1.2` en `court.ts`) pasa a **960 px/s** en partida normal y a **1200 px/s** en muerte súbita (se recalcula solo desde las constantes).
- Niveles para alcanzar el tope normal: 13 (≈52 rebotes). En muerte súbita: 21 niveles (≈84 rebotes).

### Nota de balance
- Las paletas de la IA tienen topes de **170 / 230 / 270 / 310 px/s**. Con una bola base de 500 px/s la IA puede quedarse corta; si se nota demasiado, habría que subir la velocidad máxima de la IA o reducir la velocidad inicial.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.

## Animación de activación de la Tezuka Phantom (2026-11-13)

### Nueva animación
- Al activarse la Phantom se dispara un **ciclón inverso al de la Tezuka Zone** desde la cara de la paleta:
  - **Anillos de presión** que se expanden hacia afuera y se desvanecen.
  - **Brazos espirales** con curvatura invertida (`curlDirection = -1`) que crecen radialmente.
  - **Giro en sentido contrario** al de la Zone (`phantomAngle` decrece).
  - **Destello inicial** cian/blanco en el ojo de la paleta.
  - Duración aproximada: **0.9 s**, con fade-in/fade-out.

### Implementación
- `src/game/effects/tezuka-cyclone.ts`:
  - Nuevos gráficos independientes (`phantomGraphics`) para que la animación no sea borrada por el ciclo de la Zone.
  - `triggerPhantomBurst(x, y)` y `updatePhantomBurst(delta)`.
  - `clearZone()` separado de `clear()` para limpiar solo la Zone sin matar el burst.
  - `refreshVisibility()` mantiene visible el contenedor si cualquiera de los dos efectos está activo.
- `src/game/scenes/Game.ts`:
  - `phantomWasActive` detecta la transición `false → true` de la Phantom y llama a `triggerPhantomBurst()` en la cara de la paleta.
  - `updatePhantomBurst(delta)` se ejecuta cada frame dentro de `updateTezukaEffects()`.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.

## Phantom en cualquier pared + saque a media velocidad (2026-11-13)

### Activación de la Tezuka Phantom
- `registerWallHit()` ya **no recibe ni comprueba el lado de la pared**: la Phantom se activa con cualquier rebote posterior al golpe del jugador que tiene la Tezuka Zone activa.
- `shouldApplyPhantomBounce()` tampoco depende del lado: devuelve `true` si la Phantom ya está activa o si el último golpeador tiene la Zone activa.
- `Game.updateWalls()` y `resolveWallBounce()` se simplificaron para no pasar el lado de la cancha.

### Saque a la mitad de la velocidad máxima activa
- `Game.serveBall()` calcula la velocidad del saque como `maxSpeed / 2`:
  - Partida normal: `BALL_MAX_SPEED (800) / 2` → **400 px/s**.
  - Muerte súbita: `SUDDEN_DEATH_MAX_SPEED (1000) / 2` → **500 px/s**.
- Se añadió el flag `serveInFlight`: `registerBounce()` no incrementa rebotes ni sube la velocidad mientras la bola está en el saque.
- `handlePaddleHit()` limpia `serveInFlight` antes de llamar a `registerBounce()`, así que desde el primer golpe de paleta la velocidad vuelve al comportamiento normal (`currentBallSpeed`).
- `init()` y `resetRound()` reinician `serveInFlight` a `false` para evitar estados colgados entre rondas.

### Archivos modificados
- `src/game/logic/tezuka-zone.ts`: `registerWallHit()` y `shouldApplyPhantomBounce()` sin parámetro de lado.
- `src/game/scenes/Game.ts`: saque a `maxSpeed / 2`, flag `serveInFlight`, limpieza en el golpe de paleta y en los resets.

### Verificación
- `npx tsc --noEmit` → ✅ sin errores.
- `pnpm build-nolog` → ✅ build de producción exitoso.
- `npx playwright test --config playwright.capture.config.ts -g "TEZUKA ZONE"` → ✅ 1 test pasado.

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
