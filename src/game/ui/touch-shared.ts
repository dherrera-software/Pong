/**
 * Estado compartido y detección de dispositivo para la capa táctil.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import type { CpuPaddleChoice } from '../types';

export type LeftTouchZoneMode = 'player1' | 'hidden';
export type RightTouchZoneMode = 'player2' | 'paddle-selector' | 'hidden';

export interface TouchControlCallbacks {
    /** Se llama cuando se debe pausar el juego (overlay vertical o botón pausa). */
    onPause: () => void;
    /** Se llama cuando se debe reanudar el juego (giró a horizontal). */
    onResume: () => void;
    /** Se llama cuando cambia el estado de entrada táctil de un jugador. */
    onTouchInput: (player: 1 | 2, up: boolean, down: boolean) => void;
    /** Modo de la zona izquierda en-game: controles P1 o oculta (Invitado online). */
    leftZoneMode?: LeftTouchZoneMode;
    /** Modo de la zona derecha en-game: controles P2 (2P) o selector de paleta (1P). */
    rightZoneMode?: RightTouchZoneMode;
    /** Paleta inicial mostrada en el selector móvil (modo 1P). */
    initialCpuPaddle?: CpuPaddleChoice;
    /** Se llama al pulsar arriba/abajo en el selector de paleta móvil (modo 1P). */
    onPaddleCycle?: (direction: -1 | 1) => void;
    /** Doble toque arriba/abajo para habilidad Rai (paleta negra). */
    onRaiTap?: (player: 1 | 2, dir: -1 | 1) => void;
    /** Se llama al pulsar el botón táctil de pantalla completa durante una partida. */
    onFullscreenToggle?: () => void;
}

export type NavDirection = 'up' | 'down' | 'left' | 'right';

export interface NavigationCallbacks {
    onNavigate: (direction: NavDirection) => void;
    onSelect: () => void;
    onBack: () => void;
}

export interface PaddleSelectCallbacks {
    onP1Navigate: (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => void;
    onP1Confirm: () => void;
    onP2Navigate: (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => void;
    onP2Confirm: () => void;
    onBack: () => void;
}

/** Estado mutable compartido por todos los módulos táctiles. */
export const touchUiState = {
    gameCallbacks: null as TouchControlCallbacks | null,
    navCallbacks: null as NavigationCallbacks | null,
    paddleSelectCallbacks: null as PaddleSelectCallbacks | null,
    isLocked: false,
    orientationInitialized: false,
    inGameTouchInitialized: false,
    pauseInitialized: false,
    fullscreenInitialized: false,
    navInitialized: false,
    paddleSelectInitialized: false,
    touchArmedForFullscreen: false,
    leftZoneMode: 'player1' as LeftTouchZoneMode,
    rightZoneMode: 'player2' as RightTouchZoneMode,
    cpuPaddle: 'null' as CpuPaddleChoice,
    touchState: {
        p1: { up: false, down: false },
        p2: { up: false, down: false },
    },
};

export function el(id: string): HTMLElement | null {
    return document.getElementById(id);
}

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
