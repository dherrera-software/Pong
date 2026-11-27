/**
 * Controles táctiles dentro de la partida, botón de pausa y pantalla completa.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import { el, isTouchDevice, syncDeviceBodyClass, touchUiState, type TouchControlCallbacks } from './touch-shared';
import { ensureMobileFullscreen, toggleFullscreen } from './touch-fullscreen';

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
            touchUiState.touchState.p1.up = up;
            touchUiState.touchState.p1.down = down;
        } else {
            touchUiState.touchState.p2.up = up;
            touchUiState.touchState.p2.down = down;
        }
        updateVisuals(up, down);
        touchUiState.gameCallbacks?.onTouchInput(player, up, down);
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
    touchUiState.gameCallbacks = cb;

    if (!isTouchDevice()) {
        hideTouchControls();
        return;
    }

    if (touchUiState.inGameTouchInitialized) return;
    touchUiState.inGameTouchInitialized = true;

    setupPlayerTouchZone(el('touch-zone-left'), 1, 'game-btn-p1-up', 'game-btn-p1-down');
    setupPlayerTouchZone(el('touch-zone-right'), 2, 'game-btn-p2-up', 'game-btn-p2-down');
}

// ─── Botón de pausa flotante (móvil) ───

export function initPauseButton(cb: TouchControlCallbacks): void {
    syncDeviceBodyClass();
    touchUiState.gameCallbacks = cb;

    const pauseBtn = el('pause-btn-mobile');
    if (!isTouchDevice() || !pauseBtn) {
        if (pauseBtn) pauseBtn.classList.remove('is-visible');
        return;
    }

    if (touchUiState.pauseInitialized) return;
    touchUiState.pauseInitialized = true;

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

// ─── Botón de pantalla completa flotante (móvil) ───

export function initFullscreenButton(): void {
    syncDeviceBodyClass();
    const fsBtn = el('fullscreen-btn-mobile');
    if (!isTouchDevice() || !fsBtn) {
        if (fsBtn) fsBtn.classList.remove('is-visible');
        return;
    }

    if (touchUiState.fullscreenInitialized) return;
    touchUiState.fullscreenInitialized = true;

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

// ─── Control de visibilidad de zonas en-game ───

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
    touchUiState.touchState.p1.up = false;
    touchUiState.touchState.p1.down = false;
    touchUiState.touchState.p2.up = false;
    touchUiState.touchState.p2.down = false;

    touchUiState.gameCallbacks?.onTouchInput(1, false, false);
    touchUiState.gameCallbacks?.onTouchInput(2, false, false);
}

export function getTouchState() {
    return { ...touchUiState.touchState };
}
