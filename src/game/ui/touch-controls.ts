/**
 * touch-controls.ts — Capa de UX para dispositivos móviles y tablets.
 *
 * Responsabilidades:
 * 1. Detección robusta de dispositivos táctiles (móviles, tablets tipo iPad/Android, o simulación).
 * 2. Bloqueo de orientación GLOBAL: si el dispositivo está en vertical (alto > ancho)
 *    muestra overlay a pantalla completa ("Gira tu dispositivo") y pausa el juego.
 * 3. Zonas táctiles en pantalla para 2 jugadores (mitad izquierda P1 cian, mitad derecha P2 magenta)
 *    con botones de flechas SVG transparentes con reborde neón idénticos a los del arcade.
 * 4. Sección de controles de navegación táctil (overlay con D-pad direccional completo y
 *    botones de acción OK / ESC) para navegar menús (MainMenu, PauseMenu, GameOver) en móviles/tablets.
 * 5. Botón de pausa flotante en la esquina superior derecha (móvil).
 * 6. Manejo limpio de eventos táctiles multitáctiles (touchstart, touchmove, touchend) con preventDefault().
 */

// ─── Tipos ───

export interface TouchControlCallbacks {
    /** Se llama cuando se debe pausar el juego (overlay vertical o botón pausa). */
    onPause: () => void;
    /** Se llama cuando se debe reanudar el juego (giró a horizontal). */
    onResume: () => void;
    /** Se llama cuando cambia el estado de entrada táctil de un jugador. */
    onTouchInput: (player: 1 | 2, up: boolean, down: boolean) => void;
}

export type NavDirection = 'up' | 'down' | 'left' | 'right';

export interface NavigationCallbacks {
    onNavigate: (direction: NavDirection) => void;
    onSelect: () => void;
    onBack: () => void;
}

export interface PaddleSelectCallbacks {
    onP1Navigate: (direction: 1 | -1) => void;
    onP1Confirm: () => void;
    onP2Navigate: (direction: 1 | -1) => void;
    onP2Confirm: () => void;
    onBack: () => void;
}

// ─── Detección de dispositivo táctil (móvil / tablet) ───

/**
 * Detecta si el dispositivo actual es un móvil o tablet.
 * En PC (Windows, Mac, Linux de escritorio con teclado/ratón), devuelve estrictamente FALSE.
 */
export function isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;

    // Permitir forzar modo táctil en desarrollo/testing con ?touch o #touch
    if (window.location.search.includes('touch') || window.location.hash.includes('touch')) {
        return true;
    }

    // 1. Client Hints (Chromium en móviles devuelve mobile: true)
    const uaData = (navigator as any).userAgentData;
    if (uaData && typeof uaData.mobile === 'boolean' && uaData.mobile) {
        return true;
    }

    const ua = navigator.userAgent || '';

    // 2. Dispositivos móviles y tablets nativos identificados por User-Agent
    const isMobileUA = /Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i.test(ua);
    if (isMobileUA) return true;

    // 3. iPad en iPadOS 13+ (se identifica como Macintosh con pantalla multitáctil)
    const isIPad = /Macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 2;
    if (isIPad) return true;

    // 4. Si el puntero primario es táctil (coarse) y NO tiene ratón fino (fine),
    // es un entorno táctil / emulador móvil (como Playwright con isMobile: true o DevTools responsive)
    const isPureTouchPointer = window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(pointer: fine)').matches;
    if (isPureTouchPointer) return true;

    // En cualquier otro caso (PC de escritorio o laptop con ratón/trackpad):
    // Es PC, por tanto NO debe mostrar controles táctiles sobrepuestos
    return false;
}

/**
 * Sincroniza la clase del body ('is-desktop-device' o 'is-mobile-device')
 * para garantizar a nivel de CSS que nunca se muestren botones sobrepuestos en PC.
 */
export function syncDeviceBodyClass(): void {
    if (typeof document === 'undefined') return;
    if (isTouchDevice()) {
        document.body.classList.add('is-mobile-device');
        document.body.classList.remove('is-desktop-device');
    } else {
        document.body.classList.add('is-desktop-device');
        document.body.classList.remove('is-mobile-device');
    }
}

if (typeof window !== 'undefined') {
    syncDeviceBodyClass();
    window.addEventListener('resize', syncDeviceBodyClass);

    // En móviles, el primer toque del usuario solicita pantalla completa de inmediato
    window.addEventListener(
        'touchstart',
        () => {
            if (isTouchDevice()) {
                ensureMobileFullscreen();
            }
        },
        { passive: true }
    );

    document.addEventListener('fullscreenchange', () => {
        window.scrollTo(0, 0);
        window.dispatchEvent(new Event('resize'));
        setTimeout(() => {
            window.scrollTo(0, 0);
            window.dispatchEvent(new Event('resize'));
        }, 120);
    });
}



// ─── Estado interno ───

let gameCallbacks: TouchControlCallbacks | null = null;
let navCallbacks: NavigationCallbacks | null = null;
let isLocked = false;

let orientationInitialized = false;
let inGameTouchInitialized = false;
let pauseInitialized = false;
let fullscreenInitialized = false;
let navInitialized = false;

// Estado de entrada táctil para paletas P1 y P2
const touchState = {
    p1: { up: false, down: false },
    p2: { up: false, down: false },
};

function el(id: string): HTMLElement | null {
    return document.getElementById(id);
}

// ─── 1. Bloqueo de orientación y pantalla completa (GLOBAL) ───

let touchArmedForFullscreen = false;

function armFullscreenOnNextTouch(): void {
    if (touchArmedForFullscreen || typeof window === 'undefined') return;
    touchArmedForFullscreen = true;

    const handler = () => {
        window.removeEventListener('touchstart', handler);
        window.removeEventListener('touchend', handler);
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('click', handler);
        touchArmedForFullscreen = false;

        window.scrollTo(0, 0);
        const doc = document as any;
        const docEl = document.documentElement as any;
        if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
            const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen;
            if (req) {
                req.call(docEl).catch(() => {});
            }
        }
    };

    window.addEventListener('touchstart', handler, { passive: true });
    window.addEventListener('touchend', handler, { passive: true });
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('click', handler, { passive: true });
}

/**
 * Solicita pantalla completa EXCLUSIVAMENTE en dispositivos móviles y tablets.
 * En PC (escritorio / laptop con teclado y ratón), NUNCA solicita pantalla completa.
 */
export function ensureMobileFullscreen(): void {
    if (!isTouchDevice()) return; // NUNCA en PC!

    const doc = document as any;
    const isFullscreen = !!(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
    );

    if (!isFullscreen) {
        triggerFullscreen();
    }
}

/**
 * Alterna pantalla completa (usado por el botón táctil de pantalla completa en móvil).
 */
export function toggleFullscreen(): void {
    if (typeof document === 'undefined') return;

    window.scrollTo(0, 0);

    const doc = document as any;
    const isFullscreen = !!(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
    );

    if (isFullscreen) {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen || doc.msExitFullscreen;
        if (exit) exit.call(doc).catch(() => {});
    } else {
        triggerFullscreen();
    }
}

/**
 * Solicita pantalla completa de forma segura al girar a horizontal o interactuar.
 * Resetea el scroll para evitar desplazamientos verticales ("descuadre hacia abajo").
 */
export function triggerFullscreen(): void {
    if (typeof document === 'undefined') return;
    if (!isTouchDevice()) return; // NUNCA forzar pantalla completa en PC!

    window.scrollTo(0, 0);

    const doc = document as any;
    const docEl = document.documentElement as any;

    const isFullscreen = !!(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
    );

    if (!isFullscreen) {
        const req =
            docEl.requestFullscreen ||
            docEl.webkitRequestFullscreen ||
            docEl.webkitRequestFullScreen ||
            docEl.mozRequestFullScreen ||
            docEl.msRequestFullscreen;

        if (req) {
            try {
                const promise = req.call(docEl);
                if (promise && typeof promise.catch === 'function') {
                    promise.catch(() => {
                        armFullscreenOnNextTouch();
                    });
                }
            } catch {
                armFullscreenOnNextTouch();
            }
        }
    }

    try {
        if (screen.orientation && (screen.orientation as any).lock) {
            (screen.orientation as any).lock('landscape').catch(() => {});
        }
    } catch {
        // Ignorar si el navegador no permite bloqueo programático
    }
}

function shouldLockOrientation(): boolean {
    const isPortrait = window.innerHeight > window.innerWidth;
    if (!isPortrait) return false;
    return isTouchDevice();
}

function applyOrientationLock(): void {
    if (!isTouchDevice()) {
        const lockEl = el('orientation-lock');
        if (lockEl) lockEl.classList.add('hidden');
        isLocked = false;
        return;
    }

    const lockEl = el('orientation-lock');
    const shouldLock = shouldLockOrientation();

    if (shouldLock) {
        if (lockEl) lockEl.classList.remove('hidden');

        if (!isLocked) {
            isLocked = true;
            gameCallbacks?.onPause();
        }
    } else {
        if (lockEl) lockEl.classList.add('hidden');

        if (isLocked) {
            isLocked = false;
            // ¡Transición de vertical a horizontal!
            // Aplicar pantalla completa y resetear cualquier desplazamiento
            triggerFullscreen();
            window.scrollTo(0, 0);
            window.setTimeout(() => {
                window.scrollTo(0, 0);
                window.dispatchEvent(new Event('resize'));
            }, 80);
            window.setTimeout(() => {
                window.scrollTo(0, 0);
                window.dispatchEvent(new Event('resize'));
            }, 250);
            gameCallbacks?.onResume();
        }
    }
}

/**
 * Inicializa el bloqueo de orientación vertical.
 */
export function initOrientationLock(cb?: TouchControlCallbacks): void {
    syncDeviceBodyClass();

    if (!isTouchDevice()) {
        const lockEl = el('orientation-lock');
        if (lockEl) lockEl.classList.add('hidden');
        return;
    }

    if (cb) {
        gameCallbacks = cb;
        if (isLocked) cb.onPause();
    }

    const lockEl = el('orientation-lock');
    if (lockEl && !(lockEl as any).__fsAttached) {
        (lockEl as any).__fsAttached = true;
        lockEl.addEventListener('touchstart', () => triggerFullscreen(), { passive: true });
        lockEl.addEventListener('click', () => triggerFullscreen());
    }

    if (orientationInitialized) return;
    orientationInitialized = true;

    window.addEventListener('resize', applyOrientationLock);
    window.addEventListener('orientationchange', applyOrientationLock);

    const orientationQuery = window.matchMedia?.('(orientation: portrait)');
    orientationQuery?.addEventListener?.('change', applyOrientationLock);

    applyOrientationLock();
}

export function clearOrientationCallbacks(): void {
    gameCallbacks = null;
}

export function isOrientationLocked(): boolean {
    return isLocked;
}

// ─── 2. Controles de Juego (In-Game: P1 izquierda, P2 derecha) ───

function setupPlayerTouchZone(
    _zone: HTMLElement | null,
    player: 1 | 2,
    upBtnId: string,
    downBtnId: string
): void {
    const upBtn = el(upBtnId);
    const downBtn = el(downBtnId);
    if (!upBtn || !downBtn) return;

    const updateVisuals = (up: boolean, down: boolean) => {
        if (up) upBtn.classList.add('is-active');
        else upBtn.classList.remove('is-active');

        if (down) downBtn.classList.add('is-active');
        else downBtn.classList.remove('is-active');
    };

    const applyState = (up: boolean, down: boolean) => {
        if (player === 1) {
            touchState.p1.up = up;
            touchState.p1.down = down;
        } else {
            touchState.p2.up = up;
            touchState.p2.down = down;
        }
        updateVisuals(up, down);
        gameCallbacks?.onTouchInput(player, up, down);
    };

    // Control táctil EXCLUSIVO en los botones (sin tocar canvas ni zonas vacías)
    const bindButton = (btn: HTMLElement, isUp: boolean) => {
        const start = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            ensureMobileFullscreen();
            applyState(isUp, !isUp);
        };

        const stop = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            applyState(false, false);
        };

        btn.addEventListener('touchstart', start, { passive: false });
        btn.addEventListener('touchend', stop, { passive: false });
        btn.addEventListener('touchcancel', stop, { passive: false });

        btn.addEventListener('mousedown', start);
        btn.addEventListener('mouseup', stop);
        btn.addEventListener('mouseleave', stop);
    };

    bindButton(upBtn, true);
    bindButton(downBtn, false);
}

export function initTouchControls(cb: TouchControlCallbacks): void {
    syncDeviceBodyClass();
    gameCallbacks = cb;

    if (!isTouchDevice()) {
        hideTouchControls();
        return;
    }

    if (inGameTouchInitialized) return;
    inGameTouchInitialized = true;

    setupPlayerTouchZone(el('touch-zone-left'), 1, 'game-btn-p1-up', 'game-btn-p1-down');
    setupPlayerTouchZone(el('touch-zone-right'), 2, 'game-btn-p2-up', 'game-btn-p2-down');
}

// ─── 3. Botón de pausa flotante (móvil) ───

export function initPauseButton(cb: TouchControlCallbacks): void {
    syncDeviceBodyClass();
    gameCallbacks = cb;

    const pauseBtn = el('pause-btn-mobile');
    if (!isTouchDevice() || !pauseBtn) {
        if (pauseBtn) pauseBtn.classList.remove('is-visible');
        return;
    }

    if (pauseInitialized) return;
    pauseInitialized = true;

    pauseBtn.addEventListener('click', (e: MouseEvent) => {
        e.preventDefault();
        ensureMobileFullscreen();
        cb.onPause();
    });

    pauseBtn.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
            e.preventDefault();
            ensureMobileFullscreen();
            cb.onPause();
        },
        { passive: false }
    );
}

// ─── 3b. Botón de pantalla completa flotante (móvil) ───

export function initFullscreenButton(): void {
    syncDeviceBodyClass();
    const fsBtn = el('fullscreen-btn-mobile');
    if (!isTouchDevice() || !fsBtn) {
        if (fsBtn) fsBtn.classList.remove('is-visible');
        return;
    }

    if (fullscreenInitialized) return;
    fullscreenInitialized = true;

    fsBtn.addEventListener('click', (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFullscreen();
    });

    fsBtn.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFullscreen();
        },
        { passive: false }
    );
}

// ─── 4. Sección de Navegación Táctil (Menús, Pausa, GameOver) ───

function bindNavButton(
    buttonId: string,
    onTrigger: () => void
): void {
    const btn = el(buttonId);
    if (!btn) return;

    const trigger = (e: Event) => {
        e.preventDefault();
        ensureMobileFullscreen();
        btn.classList.add('is-active');
        onTrigger();
        window.setTimeout(() => {
            btn.classList.remove('is-active');
        }, 120);
    };

    btn.addEventListener('touchstart', trigger, { passive: false });
    btn.addEventListener('click', trigger);
}

export function initNavigationControls(): void {
    if (navInitialized) return;
    navInitialized = true;

    bindNavButton('nav-btn-up', () => navCallbacks?.onNavigate('up'));
    bindNavButton('nav-btn-down', () => navCallbacks?.onNavigate('down'));
    bindNavButton('nav-btn-left', () => navCallbacks?.onNavigate('left'));
    bindNavButton('nav-btn-right', () => navCallbacks?.onNavigate('right'));
    bindNavButton('nav-btn-ok', () => navCallbacks?.onSelect());
    bindNavButton('nav-btn-back', () => navCallbacks?.onBack());
}

export function setNavigationCallbacks(cb: NavigationCallbacks | null): void {
    navCallbacks = cb;
}

export function showNavigationControls(cb?: NavigationCallbacks): void {
    syncDeviceBodyClass();
    if (cb) {
        navCallbacks = cb;
    }

    if (!isTouchDevice()) {
        hideNavigationControls();
        return;
    }

    initNavigationControls();
    initFullscreenButton();

    const navOverlay = el('touch-nav-overlay');
    if (navOverlay) {
        navOverlay.classList.remove('hidden');
        navOverlay.classList.add('is-visible');
    }
    el('fullscreen-btn-mobile')?.classList.add('is-visible');
}

export function hideNavigationControls(): void {
    const navOverlay = el('touch-nav-overlay');
    if (navOverlay) {
        navOverlay.classList.remove('is-visible');
    }
}

// ─── 4b. Controles táctiles de selección simultánea de paletas (Móvil) ───

let paddleSelectCallbacks: PaddleSelectCallbacks | null = null;
let paddleSelectInitialized = false;

export function initPaddleSelectControls(): void {
    if (paddleSelectInitialized) return;
    paddleSelectInitialized = true;

    bindNavButton('paddle-btn-p1-up', () => paddleSelectCallbacks?.onP1Navigate(-1));
    bindNavButton('paddle-btn-p1-down', () => paddleSelectCallbacks?.onP1Navigate(1));
    bindNavButton('paddle-btn-p1-confirm', () => paddleSelectCallbacks?.onP1Confirm());

    bindNavButton('paddle-btn-p2-up', () => paddleSelectCallbacks?.onP2Navigate(-1));
    bindNavButton('paddle-btn-p2-down', () => paddleSelectCallbacks?.onP2Navigate(1));
    bindNavButton('paddle-btn-p2-confirm', () => paddleSelectCallbacks?.onP2Confirm());

    bindNavButton('paddle-btn-back', () => paddleSelectCallbacks?.onBack());
}

export function showPaddleSelectTouchControls(cb: PaddleSelectCallbacks): void {
    syncDeviceBodyClass();
    paddleSelectCallbacks = cb;

    if (!isTouchDevice()) {
        hidePaddleSelectTouchControls();
        return;
    }

    hideNavigationControls();
    hideTouchControls();
    initPaddleSelectControls();
    initFullscreenButton();

    const overlay = el('touch-paddle-select-overlay');
    if (overlay) {
        overlay.classList.remove('hidden');
        overlay.classList.add('is-visible');
    }
    el('fullscreen-btn-mobile')?.classList.add('is-visible');
}

export function updatePaddleSelectTouchStatus(p1Confirmed: boolean, p2Confirmed: boolean): void {
    const p1Btn = el('paddle-btn-p1-confirm');
    if (p1Btn) {
        if (p1Confirmed) {
            p1Btn.classList.add('is-confirmed');
            p1Btn.textContent = 'READY!';
        } else {
            p1Btn.classList.remove('is-confirmed');
            p1Btn.textContent = 'READY';
        }
    }

    const p2Btn = el('paddle-btn-p2-confirm');
    if (p2Btn) {
        if (p2Confirmed) {
            p2Btn.classList.add('is-confirmed');
            p2Btn.textContent = 'READY!';
        } else {
            p2Btn.classList.remove('is-confirmed');
            p2Btn.textContent = 'READY';
        }
    }
}

export function hidePaddleSelectTouchControls(): void {
    const overlay = el('touch-paddle-select-overlay');
    if (overlay) {
        overlay.classList.remove('is-visible');
    }
}

// ─── 5. Control de visibilidad de zonas en-game ───

export function showTouchControls(): void {
    syncDeviceBodyClass();
    if (!isTouchDevice()) {
        hideTouchControls();
        return;
    }

    initFullscreenButton();
    el('touch-zone-left')?.classList.add('is-visible');
    el('touch-zone-right')?.classList.add('is-visible');
    el('pause-btn-mobile')?.classList.add('is-visible');
    el('fullscreen-btn-mobile')?.classList.add('is-visible');
}

export function hideTouchControls(): void {
    el('touch-zone-left')?.classList.remove('is-visible');
    el('touch-zone-right')?.classList.remove('is-visible');
    el('pause-btn-mobile')?.classList.remove('is-visible');

    // Quitar clases activas de los botones
    el('game-btn-p1-up')?.classList.remove('is-active');
    el('game-btn-p1-down')?.classList.remove('is-active');
    el('game-btn-p2-up')?.classList.remove('is-active');
    el('game-btn-p2-down')?.classList.remove('is-active');

    // Resetear inputs táctiles
    touchState.p1.up = false;
    touchState.p1.down = false;
    touchState.p2.up = false;
    touchState.p2.down = false;

    gameCallbacks?.onTouchInput(1, false, false);
    gameCallbacks?.onTouchInput(2, false, false);
}

export function getTouchState() {
    return { ...touchState };
}
