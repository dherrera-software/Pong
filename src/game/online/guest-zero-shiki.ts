import { BlendModes } from '../utils/phaser-lite';
import { BALL_RADIUS } from '../config/gameplay';

interface DustPuff {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    lifeMs: number;
    maxLifeMs: number;
}

const DUST_COLOR = 0xd6cfc2;
const ZERO_SHIKI_COLOR = 0x34d399;
const ZERO_SHIKI_CORE = 0xeafff5;

/**
 * Reproductor visual cliente de Zero Shiki (polvo, marca de derrape en la pared
 * y aura esmeralda pulsante). Extraído de `guest-fx.ts` para mantener `< 500` líneas.
 */
export class GuestZeroShikiVisual {
    private readonly dustGraphics: Phaser.GameObjects.Graphics;
    private readonly glowGraphics: Phaser.GameObjects.Graphics;
    private active = false;
    private wallX = 0;
    private wallY = 0;
    private wallDir: 1 | -1 = 1;
    private elapsedMs = 0;
    private dustAccumMs = 0;
    private dust: DustPuff[] = [];
    private dirty = false;

    constructor(scene: Phaser.Scene) {
        this.dustGraphics = scene.add.graphics().setDepth(5.5);
        this.glowGraphics = scene.add.graphics().setDepth(5.6).setBlendMode(BlendModes.ADD);
    }

    public start(x: number, y: number, dir: 1 | -1): void {
        this.active = true;
        this.wallX = x;
        this.wallY = y;
        this.wallDir = dir;
        this.elapsedMs = 0;
        this.dustAccumMs = 0;
        this.dirty = true;
        for (let i = 0; i < 12; i++) {
            const maxLifeMs = 320 + Math.random() * 200;
            this.dust.push({
                x: x + (Math.random() - 0.5) * 20,
                y: y + dir * (Math.random() * 6),
                vx: (Math.random() - 0.5) * 90,
                vy: dir * (18 + Math.random() * 48),
                radius: 5 + Math.random() * 6,
                lifeMs: maxLifeMs,
                maxLifeMs,
            });
        }
    }

    public update(delta: number, flagActive: boolean, ballX: number, ballY: number): void {
        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        for (let i = this.dust.length - 1; i >= 0; i--) {
            const p = this.dust[i];
            p.lifeMs -= delta;
            if (p.lifeMs <= 0) { this.dust.splice(i, 1); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.25, dt);
            p.vy *= Math.pow(0.25, dt);
        }

        if (flagActive && !this.active) {
            this.start(ballX, ballY, ballY < 300 ? 1 : -1);
        } else if (!flagActive && this.active) {
            this.active = false;
        }

        if (!this.active && this.dust.length === 0) {
            if (this.dirty) {
                this.dustGraphics.clear();
                this.glowGraphics.clear();
                this.dirty = false;
            }
            return;
        }

        this.dirty = true;
        this.elapsedMs += delta;
        this.dustGraphics.clear();
        this.glowGraphics.clear();

        if (this.active) {
            this.dustAccumMs += delta;
            while (this.dustAccumMs >= 35) {
                this.dustAccumMs -= 35;
                const maxLifeMs = 260 + Math.random() * 140;
                this.dust.push({
                    x: ballX + (Math.random() - 0.5) * 10,
                    y: this.wallY + this.wallDir * (Math.random() * 4),
                    vx: (Math.random() - 0.5) * 32,
                    vy: this.wallDir * (12 + Math.random() * 28),
                    radius: 3.5 + Math.random() * 4.5,
                    lifeMs: maxLifeMs,
                    maxLifeMs,
                });
            }
            this.dustGraphics.lineStyle(4, DUST_COLOR, 0.55);
            this.dustGraphics.beginPath();
            this.dustGraphics.moveTo(this.wallX, this.wallY);
            this.dustGraphics.lineTo(ballX, this.wallY);
            this.dustGraphics.strokePath();

            const pulse = 1 + Math.sin(this.elapsedMs * 0.04) * 0.12;
            const r = BALL_RADIUS * 1.5 * pulse;
            this.glowGraphics.fillStyle(ZERO_SHIKI_COLOR, 0.25);
            this.glowGraphics.fillCircle(ballX, ballY, r * 1.4);
            this.glowGraphics.lineStyle(2, ZERO_SHIKI_COLOR, 0.72);
            this.glowGraphics.strokeCircle(ballX, ballY, r);
            this.glowGraphics.fillStyle(ZERO_SHIKI_CORE, 0.55);
            this.glowGraphics.fillCircle(ballX, ballY, BALL_RADIUS * 0.75);
        }

        for (const p of this.dust) {
            const t = Math.max(0, p.lifeMs / p.maxLifeMs);
            this.dustGraphics.fillStyle(DUST_COLOR, t * 0.72);
            this.dustGraphics.fillCircle(p.x, p.y, p.radius * (0.7 + 0.5 * (1 - t)));
        }
    }

    public clear(): void {
        this.active = false;
        this.dust.length = 0;
        this.dustGraphics.clear();
        this.glowGraphics.clear();
        this.dirty = false;
    }

    public destroy(): void {
        this.clear();
        this.dustGraphics.destroy();
        this.glowGraphics.destroy();
    }
}
