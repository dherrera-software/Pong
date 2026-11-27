/**
 * touch-controls.ts — Capa de UX para dispositivos móviles y tablets.
 *
 * Este archivo actúa como fachada pública: reexporta los módulos especializados
 * y mantiene los listeners globales que antes vivían aquí. La implementación se
 * dividió para cumplir el límite de 500 líneas por archivo del proyecto.
 */

export * from './touch-shared';
export * from './touch-fullscreen';
export * from './touch-orientation';
export * from './touch-game';
export * from './touch-navigation';

import { isTouchDevice, syncDeviceBodyClass } from './touch-shared';
import { ensureMobileFullscreen } from './touch-fullscreen';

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
