/** Utilidades de renderizado de iconos de paleta con sombreado y brillo retro. */
import type { PaddleSkin } from '../../types';

export const SKIN_COLORS: Record<PaddleSkin, number> = {
    white: 0xf0f4f8,
    brown: 0x9b7647,
    yellow: 0xf7cf28,
    gray: 0x9aa6b5,
    cyan: 0x1ee3ff,
    pink: 0xff6fb1,
    green: 0x34d38b,
    red: 0xf0444d,
    black: 0x0b0d13,
    purple: 0xa78bfa,
    gold: 0xf59e0b,
    orange: 0xf97316,
    dark_green: 0x187947,
    blue: 0x3b82f6
};

export function getSkinGlowColor(skin: PaddleSkin): number {
    return skin === 'black' ? 0x9aa8c7 : (SKIN_COLORS[skin] ?? 0xffffff);
}

/** Dibuja una paleta retro con brillo lateral, sombreado y glow opcional. */
export function drawRetroPaddle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    skin: PaddleSkin,
    withGlow: boolean = false
): void {
    g.clear();
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy - h / 2);
    const baseColor = SKIN_COLORS[skin] ?? 0xffffff;
    const glowColor = getSkinGlowColor(skin);

    if (withGlow) {
        g.fillStyle(glowColor, 0.18);
        g.fillRect(x - 4, y - 4, w + 8, h + 8);
        g.fillStyle(glowColor, 0.24);
        g.fillRect(x - 2, y - 2, w + 4, h + 4);
    }

    if (skin === 'black') {
        g.fillStyle(0x9aa8c7, 0.95);
        g.fillRect(x, y, w, h);
        g.fillStyle(baseColor, 1);
        g.fillRect(x + 1, y + 1, w - 2, h - 2);
        // Reflejo metálico sutil en la paleta negra.
        g.fillStyle(0xffffff, 0.14);
        g.fillRect(x + 2, y + 2, Math.max(1, Math.floor(w * 0.22)), h - 4);
        g.fillStyle(0x000000, 0.25);
        for (let sy = y + 4; sy < y + h - 2; sy += 4) {
            g.fillRect(x + 2, sy, w - 4, 1);
        }
        return;
    }

    g.fillStyle(baseColor, 1);
    g.fillRect(x, y, w, h);

    // Bisel luminoso izquierdo y línea de brillo superior.
    g.fillStyle(0xffffff, 0.34);
    g.fillRect(x, y, Math.max(2, Math.floor(w * 0.2)), h);
    g.fillStyle(0xffffff, 0.22);
    g.fillRect(x, y, w, 2);

    // Sombra derecha para volumen arcade.
    g.fillStyle(0x000000, 0.22);
    g.fillRect(x + w - Math.max(2, Math.floor(w * 0.18)), y, Math.max(2, Math.floor(w * 0.18)), h);

    // Ranuras horizontales retro.
    g.fillStyle(0x000000, 0.16);
    for (let sy = y + 3; sy < y + h - 1; sy += 4) {
        g.fillRect(x, sy, w, 1);
    }
}
