import { BlendModes } from '../utils/phaser-lite';
import { BALL_RADIUS } from '../config/gameplay';

interface FlameParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    lifeMs: number;
    maxLifeMs: number;
    isEmber: boolean;
}

/**
 * Efecto visual de Ka (paleta negra):
 * Envuelve la bola en llamas vivas con estela ígnea, lenguas de fuego curvas y brasas
 * cada vez que se activa un tiro Ka.
 */
export class KaFireEffect {
    private readonly graphics: Phaser.GameObjects.Graphics;
    private particles: FlameParticle[] = [];
    private spawnAccumulator = 0;
    private elapsedMs = 0;
    private active = false;
    private ballX = 0;
    private ballY = 0;
    private dirX = 1;
    private dirY = 0;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(4.7);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    /** Estallido inicial al encender la bola en fuego tras el golpe Ka. */
    public playIgnite(x: number, y: number, vx: number, vy: number): void {
        this.active = true;
        this.ballX = x;
        this.ballY = y;
        this.updateDirection(vx, vy);

        for (let i = 0; i < 16; i++) {
            const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.35;
            const speed = 90 + Math.random() * 140;
            const isEmber = i % 3 === 0;
            this.particles.push({
                x: x + Math.cos(angle) * (BALL_RADIUS * 0.5),
                y: y + Math.sin(angle) * (BALL_RADIUS * 0.5),
                vx: Math.cos(angle) * speed - this.dirX * 60,
                vy: Math.sin(angle) * speed - 35,
                radius: isEmber ? 2.4 + Math.random() * 1.8 : 7 + Math.random() * 6,
                lifeMs: isEmber ? 320 + Math.random() * 140 : 240 + Math.random() * 120,
                maxLifeMs: isEmber ? 460 : 360,
                isEmber
            });
        }
    }

    public update(
        delta: number,
        active: boolean,
        x: number,
        y: number,
        vx: number,
        vy: number
    ): void {
        this.elapsedMs += delta;
        this.active = active;
        this.ballX = x;
        this.ballY = y;

        if (active) {
            this.updateDirection(vx, vy);
            this.spawnAccumulator += delta;
            while (this.spawnAccumulator >= 16) {
                this.spawnAccumulator -= 16;
                this.spawnTrailFlames(x, y);
            }
        } else {
            this.spawnAccumulator = 0;
        }

        const dt = delta / 1000;
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.lifeMs -= delta;
            if (p.lifeMs <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            // Convección térmica: las llamas y brasas tienden a subir y frenarse suavemente.
            p.vy -= 140 * dt;
            p.vx *= Math.pow(0.25, dt);
        }

        if (this.active || this.particles.length > 0) {
            this.draw();
        } else {
            this.graphics.clear();
        }
    }

    private updateDirection(vx: number, vy: number): void {
        const mag = Math.hypot(vx, vy);
        if (mag > 1) {
            this.dirX = vx / mag;
            this.dirY = vy / mag;
        }
    }

    private spawnTrailFlames(x: number, y: number): void {
        const backX = -this.dirX;
        const backY = -this.dirY;
        const perpX = -this.dirY;
        const perpY = this.dirX;

        // 2 partículas de llama + brasa ocasional
        for (let i = 0; i < 2; i++) {
            const lateral = (Math.random() - 0.5) * BALL_RADIUS * 1.3;
            const backSpeed = 45 + Math.random() * 85;
            const maxLifeMs = 220 + Math.random() * 110;
            this.particles.push({
                x: x + perpX * lateral + backX * (BALL_RADIUS * 0.35),
                y: y + perpY * lateral + backY * (BALL_RADIUS * 0.35),
                vx: backX * backSpeed + perpX * (Math.random() - 0.5) * 45,
                vy: backY * backSpeed + perpY * (Math.random() - 0.5) * 45 - 25,
                radius: 6 + Math.random() * 6.5,
                lifeMs: maxLifeMs,
                maxLifeMs,
                isEmber: false
            });
        }

        if (Math.random() < 0.45) {
            const lateral = (Math.random() - 0.5) * BALL_RADIUS * 1.6;
            const maxLifeMs = 280 + Math.random() * 160;
            this.particles.push({
                x: x + perpX * lateral,
                y: y + perpY * lateral,
                vx: backX * (80 + Math.random() * 90) + (Math.random() - 0.5) * 60,
                vy: backY * (80 + Math.random() * 90) - 40,
                radius: 1.8 + Math.random() * 1.6,
                lifeMs: maxLifeMs,
                maxLifeMs,
                isEmber: true
            });
        }
    }

    private draw(): void {
        const g = this.graphics;
        g.clear();

        // 1) Estela de partículas de fuego y brasas (de rojo profundo a amarillo brillante).
        for (const p of this.particles) {
            const t = Math.max(0, p.lifeMs / p.maxLifeMs); // 1 = recién nacida, 0 = muriendo
            if (p.isEmber) {
                const color = t > 0.45 ? 0xffd15c : 0xff5500;
                g.fillStyle(color, t * 0.9);
                g.fillCircle(p.x, p.y, p.radius * (0.45 + 0.55 * t));
                continue;
            }

            // Capas de fuego según edad: núcleo amarillo -> naranja -> rojo
            if (t > 0.6) {
                g.fillStyle(0xffe680, (t - 0.6) * 1.4);
                g.fillCircle(p.x, p.y, p.radius * 0.55 * t);
            }
            const midColor = t > 0.35 ? 0xff7b00 : 0xff2600;
            g.fillStyle(midColor, t * 0.55);
            g.fillCircle(p.x, p.y, p.radius * (0.45 + 0.65 * t));
        }

        if (!this.active) return;

        // 2) Corona ígnea envolvente y lenguas de fuego curvas alrededor de la bola.
        const flicker = Math.sin(this.elapsedMs * 0.032) * 1.6
            + Math.cos(this.elapsedMs * 0.057) * 1.1;

        g.fillStyle(0xff2a00, 0.28);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS + 15 + flicker);
        g.fillStyle(0xff8400, 0.46);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS + 8 + flicker * 0.7);
        g.fillStyle(0xfff0a3, 0.68);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS + 2.5 + flicker * 0.4);

        this.drawFlameTongues(g);
    }

    /** Dibuja lenguas de fuego curvas que lamen hacia atrás respecto a la dirección de la bola. */
    private drawFlameTongues(g: Phaser.GameObjects.Graphics): void {
        const backX = -this.dirX;
        const backY = -this.dirY;
        const perpX = -this.dirY;
        const perpY = this.dirX;
        const phase = this.elapsedMs * 0.018;

        const tongues = [
            { offset: 0, len: 28, width: 9, freq: 1.0 },
            { offset: -0.65, len: 22, width: 6.5, freq: 1.35 },
            { offset: 0.65, len: 22, width: 6.5, freq: 1.25 }
        ];

        for (let i = 0; i < tongues.length; i++) {
            const tg = tongues[i];
            const sway = Math.sin(phase * tg.freq + i * 2.1) * 6;
            const len = tg.len + Math.cos(phase * 1.4 + i) * 4;

            const baseX = this.ballX + perpX * (BALL_RADIUS * tg.offset);
            const baseY = this.ballY + perpY * (BALL_RADIUS * tg.offset);

            const tipX = baseX + backX * len + perpX * sway;
            const tipY = baseY + backY * len + perpY * sway - 3;

            const midX = baseX + backX * (len * 0.48) - perpX * (sway * 0.35);
            const midY = baseY + backY * (len * 0.48) - perpY * (sway * 0.35);

            // Llama exterior naranja-rojo
            this.drawCurvedFlame(g, baseX, baseY, midX, midY, tipX, tipY, perpX, perpY, tg.width, 0xff5a00, 0.55);
            // Núcleo interior dorado-blanco
            this.drawCurvedFlame(
                g,
                baseX,
                baseY,
                (baseX + midX) * 0.5,
                (baseY + midY) * 0.5,
                (midX + tipX) * 0.5,
                (midY + tipY) * 0.5,
                perpX,
                perpY,
                tg.width * 0.52,
                0xffe885,
                0.78
            );
        }
    }

    private drawCurvedFlame(
        g: Phaser.GameObjects.Graphics,
        bx: number,
        by: number,
        mx: number,
        my: number,
        tx: number,
        ty: number,
        perpX: number,
        perpY: number,
        halfWidth: number,
        color: number,
        alpha: number
    ): void {
        const steps = 8;
        const left: Array<{ x: number; y: number }> = [];
        const right: Array<{ x: number; y: number }> = [];

        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const inv = 1 - t;
            const px = inv * inv * bx + 2 * inv * t * mx + t * t * tx;
            const py = inv * inv * by + 2 * inv * t * my + t * t * ty;
            const w = halfWidth * Math.sin((1 - t) * Math.PI * 0.5);
            left.push({ x: px + perpX * w, y: py + perpY * w });
            right.push({ x: px - perpX * w, y: py - perpY * w });
        }

        g.fillStyle(color, alpha);
        g.beginPath();
        g.moveTo(left[0].x, left[0].y);
        for (let i = 1; i < left.length; i++) g.lineTo(left[i].x, left[i].y);
        for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i].x, right[i].y);
        g.closePath();
        g.fillPath();
    }

    public clearEffects(): void {
        this.active = false;
        this.spawnAccumulator = 0;
        this.particles.length = 0;
        this.graphics.clear();
    }

    public destroy(): void {
        this.clearEffects();
        this.graphics.destroy();
    }
}
