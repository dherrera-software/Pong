# Auditoría de Seguridad (Pentesting) — Pong Retro Arcade

**Fecha:** 2026-12-07
**Alcance:** `dist/` desplegado en https://dherrera-software.github.io/Pong/ , código en `src/`, cadena de build (Vite + Terser), CI (GitHub Actions) y servidores auxiliares.
**Tipo:** Revisión de código (SAST manual) + auditoría de dependencias + pruebas dinámicas HTTP contra producción.
**Autor:** Auditoría asistida por el agente.

> Conclusión ejecutiva: **sin vulnerabilidades críticas ni altas**. El juego no acepta texto del usuario, no usa `innerHTML`/`eval`/`fetch` y sanitiza `localStorage`. Los hallazgos son de **endurecimiento (defense-in-depth) y cadena de suministro**.

---

## 1. Superficie de ataque

| Componente | Exposición | Riesgo base |
|---|---|---|
| Cliente Phaser (Canvas/WebGL) | Pública | Muy bajo: sin entrada de texto libre |
| `localStorage` (`pong.audio-settings.v1`) | Local del usuario | Bajo (datos no confiables) |
| Formularios/DOM táctil | Pública | Muy bajo: solo `textContent` con constantes |
| Dependencias (Phaser, Terser, Vite) | Build/runtime | Medio (cadena de suministro) |
| Servidor de capturas `tests/_capture-server.js` | Solo dev, `127.0.0.1` | Bajo |
| CI/CD GitHub Actions | Repo | Bajo |

No hay backend, autenticación, cookies, API keys ni endpoints dinámicos.

---

## 2. Hallazgos

### H-01 — Terser 5.51.2 vulnerable a CVE-2026-140012 (moderada, CVSS 5.3)
- **Evidencia:** `pnpm audit` → `GHSA-6jpm-p5cq-9q44`, `terser >=5.0.0 <5.51.3`, instalado **5.51.2** (dependencia directa `^5.39.0`).
- **Impacto real aquí:** **muy bajo**. El CVE filtra `sourcesContent` de *sourcemaps de entrada*; este proyecto **no genera ni consume sourcemaps** en producción (`dist/` sin `.map`, verificado). No hay secretos en el código.
- **Remediación:** `pnpm up terser@^5.51.3` (dentro del rango semver, sin cambios de API).

### H-02 — Ausencia de Content-Security-Policy (baja / defensa en profundidad)
- **Evidencia:** cabeceras de producción no incluyen `Content-Security-Policy`; `dist/index.html` no tiene `<meta http-equiv="Content-Security-Policy">`.
- **Impacto:** si en el futuro se introduce cualquier sink DOM (HTML dinámico, recurso de terceros comprometido), no habría contención. Hoy el riesgo es bajo porque no existen sinks.
- **Remediación:** CSP estricta por `<meta>` (compatible con GitHub Pages) y/o `_headers` en Cloudflare Pages (el repo ya tiene `deploy:cf`).

### H-03 — Cabeceras de seguridad ausentes en producción (baja)
- **Evidencia (HEAD https://dherrera-software.github.io/Pong/):**
  - Presentes: `Strict-Transport-Security`, `Content-Type`, `ETag`, caché.
  - Ausentes: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`/`frame-ancestors`, `Cross-Origin-Opener-Policy`.
  - `Access-Control-Allow-Origin: *` (comportamiento de GitHub Pages; informativo, no hay datos sensibles).
- **Impacto:** clickjacking (bajo), MIME-sniffing (bajo), fuga de referrer (bajo).
- **Remediación:** GitHub Pages no permite cabeceras personalizadas → usar Cloudflare Pages con `_headers`, o aceptar el riesgo residual.

### H-04 — Fuente de Google Fonts de terceros (baja)
- **Evidencia:** `index.html` carga `https://fonts.googleapis.com/css2?family=Press+Start+2P` y `preconnect` a `fonts.gstatic.com`.
- **Impacto:** dependencia de disponibilidad/privacidad y origen externo que impide una CSP estricta (`font-src 'self'`). Es un vector de cadena de suministro de bajo riesgo.
- **Remediación:** autoalojar `Press Start 2P` (licencia SIL OFL, ya acreditada en CREDITS) en `public/fonts/` + `@font-face`. Elimina el origen externo.

### H-05 — Telemetría en scripts de desarrollo/build (`log.js`) (baja, solo entorno local)
- **Evidencia:** `package.json` ejecuta `node log.js dev|build`; `log.js` hace `GET https://gryzor.co/v/<event>/<phaserVersion>/<packageName>` en cada `pnpm dev`/`pnpm build`. Sin `timeout` en `https.request`.
- **Impacto:** envío de datos del proyecto desde la máquina del desarrollador; posible cuelgue del build si el host no responde. **No afecta al bundle desplegado** (CI usa `build-nolog`).
- **Remediación:** usar `dev-nolog`/`build-nolog` por defecto o eliminar `log.js` y sus referencias.

### H-06 — Hardening de CI (informativo)
- **Evidencia:** `.github/workflows/deploy-pages.yml` usa acciones por tag (`actions/checkout@v4`, `pnpm/action-setup@v4`, etc.), permisos a nivel de workflow y lockfile con `--frozen-lockfile` (bien).
- **Impacto:** las acciones por tag son mutables (riesgo de supply chain); permisos más amplios de lo necesario para el job `build`.
- **Remediación:** fijar acciones por SHA y mover `pages: write`/`id-token: write` al job `deploy`.

---

## 3. Controles correctos verificados (sin hallazgo)

- **Sin XSS:** no hay `innerHTML`, `outerHTML`, `document.write`, `insertAdjacentHTML`, `eval`, `new Function` ni `javascript:` en `src/`.
- **DOM seguro:** todas las escrituras usan `textContent` / `setAttribute` con constantes (`touch-game.ts`, `touch-navigation.ts`).
- **`localStorage` sanitizado:** `settings.ts` valida tipo numérico, finito y rango (0–100) y captura `JSON.parse`/acceso en `try/catch`; no fusiona objetos (sin prototype pollution).
- **Sin red en runtime:** no hay `fetch`/`XHR`/`WebSocket`/`postMessage` en `src/`. Las URLs `https://phaser.io` del bundle son solo banner/`gameURL` por defecto, no llamadas de red.
- **Hooks de debug en desarrollo únicamente:** `__PONG_DEBUG__` y `__PONG_GAME__` están tras `import.meta.env.DEV`. **Verificado: no aparecen en `dist/`.**
- **Sin sourcemaps en producción:** `dist/` no contiene `.map` (verificado local y en vivo → 404).
- **Servidor de capturas:** escucha en `127.0.0.1` y valida `path.normalize` + prefijo del root (traversal bloqueado); solo para tests.
- **Producción:** traversal (`../`, `%2e%2e/`) → 404/503; listado de directorios → 404.
- **Sin secretos:** escaneo de `token|secret|api_key|password|AKIA...` sin coincidencias reales.
- **Lockfile reproducibilidad:** `pnpm install --frozen-lockfile` en CI.

---

## 4. Plan de remediación propuesto

| # | Acción | Esfuerzo | Prioridad |
|---|---|---|---|
| 1 | Subir Terser a `^5.51.3` | 2 min | Alta (CVE) |
| 2 | Autoalojar `Press Start 2P` y quitar Google Fonts | 15 min | Media |
| 3 | Añadir CSP estricta por `<meta>` (probada con Playwright) | 20 min | Media |
| 4 | Añadir `public/_headers` (Cloudflare Pages) con CSP + cabeceras | 10 min | Media |
| 5 | Desactivar telemetría de `log.js` por defecto | 2 min | Baja |
| 6 | Fijar acciones CI por SHA y limitar permisos por job | 10 min | Baja |

Ninguna de estas acciones cambia el gameplay.

---

## 5. Estado de remediación (2026-12-07)

| # | Acción | Estado |
|---|---|---|
| 1 | Terser `^5.51.3` | ✅ Aplicado (`5.51.3`) |
| 2 | Autoalojar `Press Start 2P` (`public/fonts` + `public/styles/fonts.css`) | ✅ Aplicado |
| 3 | CSP estricta por `<meta>` + `<meta name="referrer">` | ✅ Aplicado y verificado |
| 4 | `public/_headers` para Cloudflare Pages | ✅ Aplicado |
| 5 | Telemetría de `log.js` eliminada (`dev`/`build` sin ping) | ✅ Aplicado (`log.js` borrado) |
| 6 | CI: acciones fijadas por SHA + permisos por job | ✅ Aplicado |

**Prueba de regresión:** `tests/security-csp.spec.ts` (en la suite de capturas) comprueba
que no hay violaciones de CSP, que la fuente se sirve desde el propio origen y que
**no existe ninguna petición a orígenes externos**, tanto en el menú como en partida.

**Verificación final:** `tsc --noEmit` ✅ · `pnpm build-nolog` ✅ · suite Playwright **9/9** ✅.

