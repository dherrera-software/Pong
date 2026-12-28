import { BlendModes } from '../utils/phaser-lite';

interface SpeedRay {
    angle: number;
    inner: number;
    outer: number;
    width: number;
    color: number;
}

interface FlashBurst {
    x: number;
    y: number;
    ageMs: number;
    maxAgeMs: number;
    rays: SpeedRay[];
}

const FLASH_DURATION_MS = 380;

/**
 * Destello radial de impacto para la paleta gris (Eighth Consciousness):
 * - Destello blanco central y líneas de velocidad cian/esmeralda al golpear.
 * - Las 5 bolas en vuelo se gestionan en EighthConsciousnessEffect.
 */
export class EighthConsciousnessBurst {
    private readonly glowGraphics: Phaser.GameObjects.Graphics;
    private flashes: FlashBurst[] = [];

    constructor(scene: Phaser.Scene) {
        this.glowGraphics = scene.add.graphics();
        this.glowGraphics.setDepth(6.1);
        this.glowGraphics.setBlendMode(BlendModes.ADD);
    }

    public trigger(x: number, y: number, _vx: number, _vy: number): void {
        const rayCount = 26;
        const rays: SpeedRay[] = [];
        const palette = [0x22d3ee, 0x34d399, 0x7dd3fc, 0xffffff];
        for (let i = 0; i < rayCount; i++) {
            const angle = (Math.PI * 2 * i) / rayCount + (Math.random() - 0.5) * 0.08;
            rays.push({
                angle,
                inner: 10 + Math.random() * 18,
                outer: 95 + Math.random() * 90,
                width: 1.5 + Math.random() * 2.5,
                color: palette[i % palette.length]
            });
        }

        this.flashes.push({
            x,
            y,
            ageMs: 0,
            maxAgeMs: FLASH_DURATION_MS,
            rays
        });
    }

    public update(delta: number): void {
        for (let i = this.flashes.length - 1; i >= 0; i--) {
            this.flashes[i].ageMs += delta;
            if (this.flashes[i].ageMs >= this.flashes[i].maxAgeMs) {
                this.flashes.splice(i, 1);
            }
        }

        if (this.flashes.length === 0) {
            this.glowGraphics.clear();
            return;
        }

        const glow = this.glowGraphics;
        glow.clear();

        for (const b of this.flashes) {
            const progress = Math.min(1, b.ageMs / b.maxAgeMs);
            const easeOut = 1 - Math.pow(1 - progress, 3);
            const fade = Math.max(0, 1 - Math.pow(progress, 1.35));

            for (const r of b.rays) {
                const startR = r.inner + easeOut * 18;
                const endR = r.inner + (r.outer - r.inner) * (0.45 + 0.55 * easeOut);
                const x0 = b.x + Math.cos(r.angle) * startR;
                const y0 = b.y + Math.sin(r.angle) * startR;
                const x1 = b.x + Math.cos(r.angle) * endR;
                const y1 = b.y + Math.sin(r.angle) * endR;

                glow.lineStyle(r.width * 2.2, r.color, fade * 0.28);
                glow.beginPath();
                glow.moveTo(x0, y0);
                glow.lineTo(x1, y1);
                glow.strokePath();

                glow.lineStyle(r.width * 0.9, 0xffffff, fade * 0.52);
                glow.beginPath();
                glow.moveTo(x0, y0);
                glow.lineTo(x1, y1);
                glow.strokePath();
            }

            const flashR = 26 + easeOut * 48;
            glow.fillStyle(0x22d3ee, fade * 0.25);
            glow.fillCircle(b.x, b.y, flashR * 1.45);
            glow.fillStyle(0xffffff, fade * 0.72);
            glow.fillCircle(b.x, b.y, flashR * 0.65);
        }
    }

    public clear(): void {
        if (this.flashes.length > 0) {
            this.flashes.length = 0;
            this.glowGraphics.clear();
        }
    }

    public destroy(): void {
        this.clear();
        this.glowGraphics.destroy();
    }
}
