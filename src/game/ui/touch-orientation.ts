/**
 * Bloqueo global de orientación vertical.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import { el, isTouchDevice, syncDeviceBodyClass, touchUiState, type TouchControlCallbacks } from './touch-shared';
import { triggerFullscreen } from './touch-fullscreen';

function shouldLockOrientation(): boolean {
    const isPortrait = window.innerHeight > window.innerWidth;
    if (!isPortrait) return false;
    return isTouchDevice();
}

function applyOrientationLock(): void {
    if (!isTouchDevice()) {
        const lockEl = el('orientation-lock');
        if (lockEl) lockEl.classList.add('hidden');
        touchUiState.isLocked = false;
        return;
    }

    const lockEl = el('orientation-lock');
    const shouldLock = shouldLockOrientation();

    if (shouldLock) {
        if (lockEl) lockEl.classList.remove('hidden');

        if (!touchUiState.isLocked) {
            touchUiState.isLocked = true;
            touchUiState.gameCallbacks?.onPause();
        }
    } else {
        if (lockEl) lockEl.classList.add('hidden');

        if (touchUiState.isLocked) {
            touchUiState.isLocked = false;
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
            touchUiState.gameCallbacks?.onResume();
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
        touchUiState.gameCallbacks = cb;
        if (touchUiState.isLocked) cb.onPause();
    }

    const lockEl = el('orientation-lock');
    if (lockEl && !(lockEl as any).__fsAttached) {
        (lockEl as any).__fsAttached = true;
        lockEl.addEventListener('touchstart', () => triggerFullscreen(), { passive: true });
        lockEl.addEventListener('click', () => triggerFullscreen());
    }

    if (touchUiState.orientationInitialized) return;
    touchUiState.orientationInitialized = true;

    window.addEventListener('resize', applyOrientationLock);
    window.addEventListener('orientationchange', applyOrientationLock);

    const orientationQuery = window.matchMedia?.('(orientation: portrait)');
    orientationQuery?.addEventListener?.('change', applyOrientationLock);

    applyOrientationLock();
}

export function clearOrientationCallbacks(): void {
    touchUiState.gameCallbacks = null;
}

export function isOrientationLocked(): boolean {
    return touchUiState.isLocked;
}
