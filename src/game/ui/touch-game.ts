/**
 * Controles táctiles dentro de la partida, botón de pausa y pantalla completa.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import { CPU_PADDLE_LABELS } from '../config/abilities';
import type { CpuPaddleChoice } from '../types';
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

    let lastTouchTriggerAt = 0;
    let upHeld = false;
    let downHeld = false;
    let raiComboFired = false;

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

            if (player === 2 && touchUiState.rightZoneMode === 'paddle-selector') {
                const now = Date.now();
                if (e.type === 'touchstart') {
                    lastTouchTriggerAt = now;
                } else if (e.type === 'mousedown' && now - lastTouchTriggerAt < 700) {
                    return;
                }
                btn.classList.add('is-active');
                touchUiState.gameCallbacks?.onPaddleCycle?.(isUp ? -1 : 1);
                return;
            }

            // Evitar doble disparo touchstart + mousedown sintético en móvil.
            const now = Date.now();
            const isTouch = e.type === 'touchstart';
            if (isTouch) {
                lastTouchTriggerAt = now;
            } else if (e.type === 'mousedown' && now - lastTouchTriggerAt < 700) {
                return;
            }

            if (isUp) upHeld = true;
            else downHeld = true;

            // Rai: activar al presionar ambos botones (arriba + abajo) simultáneamente.
            if (upHeld && downHeld && !raiComboFired) {
                raiComboFired = true;
                touchUiState.gameCallbacks?.onRaiTap?.(player, isUp ? -1 : 1);
            }

            applyState(upHeld, downHeld);
        };

        const stop = (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            if (player === 2 && touchUiState.rightZoneMode === 'paddle-selector') {
                btn.classList.remove('is-active');
                return;
            }
            if (isUp) upHeld = false;
            else downHeld = false;
            if (!upHeld || !downHeld) {
                raiComboFired = false;
            }
            applyState(upHeld, downHeld);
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

/**
 * Actualiza el indicador y color del selector móvil derecho en modo 1 Player.
 */
export function updateRightTouchPaddleLabel(choice: CpuPaddleChoice): void {
    touchUiState.cpuPaddle = choice;
    const rightZone = el('touch-zone-right');
    const badge = el('touch-right-paddle-label');

    if (rightZone && touchUiState.rightZoneMode === 'paddle-selector') {
        rightZone.setAttribute('data-paddle', choice);
    }
    if (badge) {
        badge.textContent = CPU_PADDLE_LABELS[choice];
    }
}

function syncLeftTouchZoneMode(): void {
    const leftZone = el('touch-zone-left');
    if (leftZone && touchUiState.leftZoneMode === 'hidden') {
        leftZone.classList.remove('is-visible');
    }
}

function syncRightTouchZoneMode(): void {
    const rightZone = el('touch-zone-right');
    const upBtn = el('game-btn-p2-up');
    const downBtn = el('game-btn-p2-down');
    const badge = el('touch-right-paddle-label');

    const isSelector = touchUiState.rightZoneMode === 'paddle-selector';
    const isHidden = touchUiState.rightZoneMode === 'hidden';
    if (rightZone) {
        rightZone.classList.toggle('touch-zone--selector', isSelector);
        if (isHidden) {
            rightZone.classList.remove('is-visible');
        }
        rightZone.setAttribute('aria-label', isSelector ? 'Selector de paleta' : 'Controles jugador 2');
        if (isSelector) {
            rightZone.setAttribute('data-paddle', touchUiState.cpuPaddle);
        } else {
            rightZone.removeAttribute('data-paddle');
        }
    }
    if (upBtn) {
        upBtn.setAttribute('aria-label', isSelector ? 'Paleta anterior' : 'Jugador 2 Arriba');
    }
    if (downBtn) {
        downBtn.setAttribute('aria-label', isSelector ? 'Paleta siguiente' : 'Jugador 2 Abajo');
    }
    if (badge) {
        badge.hidden = !isSelector;
        if (isSelector) {
            badge.textContent = CPU_PADDLE_LABELS[touchUiState.cpuPaddle];
        }
    }
}

export function initTouchControls(cb: TouchControlCallbacks): void {
    syncDeviceBodyClass();
    touchUiState.gameCallbacks = cb;
    touchUiState.leftZoneMode = cb.leftZoneMode ?? 'player1';
    touchUiState.rightZoneMode = cb.rightZoneMode ?? 'player2';
    touchUiState.cpuPaddle = cb.initialCpuPaddle ?? 'null';
    syncLeftTouchZoneMode();
    syncRightTouchZoneMode();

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
        touchUiState.gameCallbacks?.onPause();
    });

    pauseBtn.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
            e.preventDefault();
            ensureMobileFullscreen();
            touchUiState.gameCallbacks?.onPause();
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
        touchUiState.gameCallbacks?.onFullscreenToggle?.();
    });

    fsBtn.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFullscreen();
        touchUiState.gameCallbacks?.onFullscreenToggle?.();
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
    syncLeftTouchZoneMode();
    syncRightTouchZoneMode();
    if (touchUiState.leftZoneMode !== 'hidden') {
        el('touch-zone-left')?.classList.add('is-visible');
    } else {
        el('touch-zone-left')?.classList.remove('is-visible');
    }
    if (touchUiState.rightZoneMode !== 'hidden') {
        el('touch-zone-right')?.classList.add('is-visible');
    } else {
        el('touch-zone-right')?.classList.remove('is-visible');
    }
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

/** Invierte visualmente el orden de los botones táctiles (p. ej., Yips de la paleta azul). */
export function setTouchZoneInverted(player: 1 | 2, inverted: boolean): void {
    const zone = el(player === 1 ? 'touch-zone-left' : 'touch-zone-right');
    if (!zone) return;
    zone.classList.toggle('is-inverted', inverted);
}
