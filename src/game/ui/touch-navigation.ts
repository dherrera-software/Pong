/**
 * Navegación táctil de menús y selección simultánea de paletas.
 * Extraído de touch-controls.ts para cumplir el límite de 500 líneas por archivo.
 */

import {
    el,
    isTouchDevice,
    syncDeviceBodyClass,
    touchUiState,
    type NavigationCallbacks,
    type PaddleSelectCallbacks,
} from './touch-shared';
import { ensureMobileFullscreen } from './touch-fullscreen';
import { hideTouchControls, initFullscreenButton } from './touch-game';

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
    if (touchUiState.navInitialized) return;
    touchUiState.navInitialized = true;

    bindNavButton('nav-btn-up', () => touchUiState.navCallbacks?.onNavigate('up'));
    bindNavButton('nav-btn-down', () => touchUiState.navCallbacks?.onNavigate('down'));
    bindNavButton('nav-btn-left', () => touchUiState.navCallbacks?.onNavigate('left'));
    bindNavButton('nav-btn-right', () => touchUiState.navCallbacks?.onNavigate('right'));
    bindNavButton('nav-btn-ok', () => touchUiState.navCallbacks?.onSelect());
    bindNavButton('nav-btn-back', () => touchUiState.navCallbacks?.onBack());
}

export function setNavigationCallbacks(cb: NavigationCallbacks | null): void {
    touchUiState.navCallbacks = cb;
}

export function showNavigationControls(cb?: NavigationCallbacks): void {
    syncDeviceBodyClass();
    if (cb) {
        touchUiState.navCallbacks = cb;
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

// ─── Controles táctiles de selección simultánea de paletas (Móvil) ───

export function initPaddleSelectControls(): void {
    if (touchUiState.paddleSelectInitialized) return;
    touchUiState.paddleSelectInitialized = true;

    bindNavButton('paddle-btn-p1-up', () => touchUiState.paddleSelectCallbacks?.onP1Navigate(0, -1));
    bindNavButton('paddle-btn-p1-down', () => touchUiState.paddleSelectCallbacks?.onP1Navigate(0, 1));
    bindNavButton('paddle-btn-p1-left', () => touchUiState.paddleSelectCallbacks?.onP1Navigate(-1, 0));
    bindNavButton('paddle-btn-p1-right', () => touchUiState.paddleSelectCallbacks?.onP1Navigate(1, 0));
    bindNavButton('paddle-btn-p1-confirm', () => touchUiState.paddleSelectCallbacks?.onP1Confirm());

    bindNavButton('paddle-btn-p2-up', () => touchUiState.paddleSelectCallbacks?.onP2Navigate(0, -1));
    bindNavButton('paddle-btn-p2-down', () => touchUiState.paddleSelectCallbacks?.onP2Navigate(0, 1));
    bindNavButton('paddle-btn-p2-left', () => touchUiState.paddleSelectCallbacks?.onP2Navigate(-1, 0));
    bindNavButton('paddle-btn-p2-right', () => touchUiState.paddleSelectCallbacks?.onP2Navigate(1, 0));
    bindNavButton('paddle-btn-p2-confirm', () => touchUiState.paddleSelectCallbacks?.onP2Confirm());

    bindNavButton('paddle-btn-back', () => touchUiState.paddleSelectCallbacks?.onBack());
}

export function showPaddleSelectTouchControls(cb: PaddleSelectCallbacks): void {
    syncDeviceBodyClass();
    touchUiState.paddleSelectCallbacks = cb;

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
