import { BlendModes } from '../utils/phaser-lite';
import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';

export interface HabuTrailPoint {
    x: number;
    y: number;
}

interface CornerFlash {
    x: number;
    y: number;
    lifeMs: number;
    maxLifeMs: number;
    radius: number;
    rotation: number;
    rayScales: number[];
}

/**
 * Renderizador visual de Habu / Ohabu (paleta morada):
 * - Cinta amarilla ancha, fluida y cónica (suavizada con curvas cuadráticas)
 *   en capas aditivas halo/cuerpo/núcleo.
 * - Destellos estelares asimétricos e intensos en cada giro brusco/quiebre.
 * - Bola estirada en óvalo dorado brillante orientada según la velocidad.
 */
export class HabuVisuals {
    private readonly graphics: Phaser.GameObjects.Graphics;
    private trailPoints: HabuTrailPoint[] = [];
    private flashes: CornerFlash[] = [];
    private vx = 1;
    private vy = 0;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(4.6);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    public pushTrailPoint(x: number, y: number): void {
        const last = this.trailPoints[this.trailPoints.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 1.5) return;

        this.trailPoints.push({ x, y });
        const max = ABILITIES.PURPLE.HABU_TRAIL_POINTS;
        if (this.trailPoints.length > max) {
            this.trailPoints.splice(0, this.trailPoints.length - max);
        }
    }

    public spawnFlash(x: number, y: number, radius: number): void {
        const maxLifeMs = ABILITIES.PURPLE.HABU_FLASH_DURATION_MS;
        const rayCount = 12;
        const rayScales: number[] = [];
        for (let i = 0; i < rayCount; i++) {
            // Alternar rayos largos y cortos con ligera asimetría tipo destello anime.
            const base = i % 2 === 0 ? 1.0 : 0.62;
            rayScales.push(base + Math.random() * 0.35);
        }
        this.flashes.push({
            x,
            y,
            lifeMs: maxLifeMs,
            maxLifeMs,
            radius,
            rotation: Math.random() * Math.PI,
            rayScales
        });
    }

    public update(delta: number, vx: number, vy: number): void {
        this.vx = vx;
        this.vy = vy;

        for (let i = this.flashes.length - 1; i >= 0; i--) {
            this.flashes[i].lifeMs -= delta;
            if (this.flashes[i].lifeMs <= 0) {
                this.flashes.splice(i, 1);
            }
        }

        if (this.trailPoints.length < 2 && this.flashes.length === 0) {
            this.graphics.clear();
            return;
        }

        this.draw();
    }

    private draw(): void {
        const g = this.graphics;
        g.clear();

        const color = ABILITIES.PURPLE.HABU_TRAIL_COLOR;
        const core = ABILITIES.PURPLE.HABU_TRAIL_CORE_COLOR;

        if (this.trailPoints.length >= 2) {
            const smooth = this.buildSmoothSpline(this.trailPoints);
            // 1) Cinta exterior ancha amarilla luminosa.
            this.drawTaperedRibbon(g, smooth, 10, 26, color, 0.24);
            // 2) Cuerpo principal amarillo brillante.
            this.drawTaperedRibbon(g, smooth, 4.5, 13, 0xfff352, 0.58);
            // 3) Núcleo interno crema-blanco.
            this.drawTaperedRibbon(g, smooth, 2, 6, core, 0.92);

            const head = smooth[smooth.length - 1];
            this.drawSpeedBall(g, head.x, head.y, color, core);
        }

        // Destellos estelares explosivos en cada vértice/giro brusco.
        for (const flash of this.flashes) {
            this.drawStarburst(g, flash, color, core);
        }
    }

    private drawTaperedRibbon(
        g: Phaser.GameObjects.Graphics,
        pts: readonly HabuTrailPoint[],
        minWidth: number,
        maxWidth: number,
        color: number,
        maxAlpha: number
    ): void {
        const total = pts.length;
        if (total < 2) return;

        for (let i = 1; i < total; i++) {
            const t0 = (i - 1) / (total - 1);
            const t1 = i / (total - 1);
            const alpha = (0.12 + 0.88 * Math.pow(t1, 0.75)) * maxAlpha;
            if (alpha <= 0.02) continue;

            const w0 = (minWidth + (maxWidth - minWidth) * t0) * 0.5;
            const w1 = (minWidth + (maxWidth - minWidth) * t1) * 0.5;

            const p0 = pts[i - 1];
            const p1 = pts[i];
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            g.fillStyle(color, alpha);
            g.beginPath();
            g.moveTo(p0.x + nx * w0, p0.y + ny * w0);
            g.lineTo(p1.x + nx * w1, p1.y + ny * w1);
            g.lineTo(p1.x - nx * w1, p1.y - ny * w1);
            g.lineTo(p0.x - nx * w0, p0.y - ny * w0);
            g.closePath();
            g.fillPath();
        }
    }

    /** Dibuja la pelota estirada en un óvalo dorado brillante según su dirección de vuelo. */
    private drawSpeedBall(
        g: Phaser.GameObjects.Graphics,
        x: number,
        y: number,
        color: number,
        core: number
    ): void {
        const angle = Math.atan2(this.vy, this.vx);
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const rx = BALL_RADIUS * 1.95;
        const ry = BALL_RADIUS * 0.85;

        const drawOval = (scaleX: number, scaleY: number, fill: number, alpha: number): void => {
            const steps = 16;
            g.fillStyle(fill, alpha);
            g.beginPath();
            for (let i = 0; i < steps; i++) {
                const a = (Math.PI * 2 * i) / steps;
                const lx = Math.cos(a) * rx * scaleX;
                const ly = Math.sin(a) * ry * scaleY;
                const px = x + lx * cosA - ly * sinA;
                const py = y + lx * sinA + ly * cosA;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.closePath();
            g.fillPath();
        };

        drawOval(1.45, 1.55, color, 0.28);
        drawOval(1.08, 1.12, 0xffe838, 0.88);
        drawOval(0.72, 0.68, core, 0.96);
    }

    /** Destello estelar asimétrico tipo impacto anime en cada quiebre del látigo. */
    private drawStarburst(
        g: Phaser.GameObjects.Graphics,
        flash: CornerFlash,
        color: number,
        core: number
    ): void {
        const progress = Math.max(0, flash.lifeMs / flash.maxLifeMs);
        const burstScale = 0.60 + 0.72 * Math.pow(progress, 0.65);
        const spikes = flash.rayScales.length;
        const innerBase = flash.radius * 0.28 * burstScale;

        const traceStar = (scale: number): void => {
            g.beginPath();
            for (let i = 0; i < spikes * 2; i++) {
                const angle = flash.rotation + (i * Math.PI) / spikes;
                const isOuter = i % 2 === 0;
                const r = isOuter
                    ? flash.radius * flash.rayScales[i / 2] * burstScale * scale
                    : innerBase * scale;
                const px = flash.x + Math.cos(angle) * r;
                const py = flash.y + Math.sin(angle) * r;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.closePath();
            g.fillPath();
        };

        // Halo amarillo exterior amplio.
        g.fillStyle(color, 0.42 * progress);
        traceStar(1.22);
        // Cuerpo amarillo brillante.
        g.fillStyle(0xfff352, 0.72 * progress);
        traceStar(0.95);
        // Núcleo blanco intenso.
        g.fillStyle(core, 0.95 * progress);
        traceStar(0.55);
        g.fillStyle(0xffffff, 0.98 * progress);
        g.fillCircle(flash.x, flash.y, flash.radius * 0.22 * burstScale);
    }

    /** Subdivide los puntos con curvas cuadráticas de punto medio para lograr curvas fluidas. */
    private buildSmoothSpline(points: readonly HabuTrailPoint[]): HabuTrailPoint[] {
        if (points.length <= 2) return [...points];

        const out: HabuTrailPoint[] = [points[0]];
        for (let i = 1; i < points.length - 1; i++) {
            const p0 = points[i - 1];
            const p1 = points[i];
            const p2 = points[i + 1];

            const m0x = (p0.x + p1.x) * 0.5;
            const m0y = (p0.y + p1.y) * 0.5;
            const m1x = (p1.x + p2.x) * 0.5;
            const m1y = (p1.y + p2.y) * 0.5;

            const sub = 3;
            for (let s = 1; s <= sub; s++) {
                const t = s / sub;
                const inv = 1 - t;
                out.push({
                    x: inv * inv * m0x + 2 * inv * t * p1.x + t * t * m1x,
                    y: inv * inv * m0y + 2 * inv * t * p1.y + t * t * m1y
                });
            }
        }
        out.push(points[points.length - 1]);
        return out;
    }

    public clear(): void {
        if (this.trailPoints.length > 0 || this.flashes.length > 0) {
            this.trailPoints.length = 0;
            this.flashes.length = 0;
            this.graphics.clear();
        }
    }

    public destroy(): void {
        this.clear();
        this.graphics.destroy();
    }
}
