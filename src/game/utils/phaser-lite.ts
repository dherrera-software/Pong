/**
 * Constantes y helpers matemáticos compatibles con Phaser sin importar el runtime
 * de navegador de `phaser`, permitiendo ejecutar la física y habilidades en Node.js
 * y Cloudflare Workers.
 */
export const BlendModes = {
    NORMAL: 0,
    ADD: 1,
} as const;

export const PhaserMath = {
    Between(min: number, max: number): number {
        return Math.floor(Math.random() * (max - min + 1) + min);
    },
    FloatBetween(min: number, max: number): number {
        return Math.random() * (max - min) + min;
    },
    Clamp(value: number, min: number, max: number): number {
        return Math.max(min, Math.min(max, value));
    },
    DegToRad(degrees: number): number {
        return degrees * (Math.PI / 180);
    },
} as const;
