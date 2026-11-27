/**
 * Pantalla completa y bloqueo de orientación para móviles/tablets.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import { isTouchDevice, touchUiState } from './touch-shared';

function armFullscreenOnNextTouch(): void {
    if (touchUiState.touchArmedForFullscreen || typeof window === 'undefined') return;
    touchUiState.touchArmedForFullscreen = true;

    const handler = () => {
        window.removeEventListener('touchstart', handler);
        window.removeEventListener('touchend', handler);
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('click', handler);
        touchUiState.touchArmedForFullscreen = false;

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
