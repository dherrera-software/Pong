import { BlendModes } from '../utils/phaser-lite';
import { BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH, PADDLE_MARGIN } from '../config/gameplay';

interface Vec2 {
    x: number;
    y: number;
}

interface BurstOrigin {
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    ageMs: number;
    maxAgeMs: number;
}

interface GoldDust {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    lifeMs: number;
    maxLifeMs: number;
}

export interface EntakuLatticeCurve {
    p0: Vec2;
    p1: Vec2;
    p2: Vec2;
    p3: Vec2;
}

export type EntakuVisualPhase = 'idle' | 'charging' | 'launched';

const BEAM_COUNT_PER_FAMILY = 4;

/**
 * Evalúa un punto en una curva Bézier cúbica para t en [0, 1].
 */
export function evalEntakuCurve(curve: EntakuLatticeCurve, t: number): Vec2 {
    const u = Math.max(0, Math.min(1, t));
    const inv = 1 - u;
    const it2 = inv * inv;
    const u2 = u * u;
    return {
        x: inv * it2 * curve.p0.x + 3 * it2 * u * curve.p1.x + 3 * inv * u2 * curve.p2.x + u2 * u * curve.p3.x,
        y: inv * it2 * curve.p0.y + 3 * it2 * u * curve.p1.y + 3 * inv * u2 * curve.p2.y + u2 * u * curve.p3.y
    };
}

/**
 * Renderizador visual secuencial de Entaku Shot (paleta dorada):
 * - Fase 1 ('charging'): anillo giratorio de ecos de la bola con neblina luminosa en la pared.
 * - Fase 2 ('launched'): vórtice espiral dorado al salir disparada.
 * - Fase 3 ('launched' continuo hasta ser devuelta): malla curva en espacio de mundo con
 *   8 haces dorados entrecruzados; la pelota real viaja por una de esas 8 curvas al azar.
 */
export class EntakuVisuals {
    private readonly graphics: Phaser.GameObjects.Graphics;
    private bursts: BurstOrigin[] = [];
    private dust: GoldDust[] = [];
    private latticeCurves: EntakuLatticeCurve[] = [];
    private elapsedMs = 0;
    private dustAccumulator = 0;
    private chargeProgress = 0;
    private latticeReveal = 0;
    private launchDirX = 1;
    private launchDirY = 0;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(4.7);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    /** Inicia la fase de carga en la pared (Imagen 1). */
    public startCharge(x: number, y: number): void {
        this.chargeProgress = 0;
        this.latticeReveal = 0;
        this.bursts.length = 0;
        this.latticeCurves.length = 0;

        for (let i = 0; i < 10; i++) {
            const angle = (Math.PI * 2 * i) / 10;
            const r = BALL_RADIUS * 2.2;
            const maxLifeMs = 240 + Math.random() * 140;
            this.dust.push({
                x: x + Math.cos(angle) * r,
                y: y + Math.sin(angle) * r,
                vx: -Math.cos(angle) * 40,
                vy: -Math.sin(angle) * 40,
                radius: 1.5 + Math.random() * 1.8,
                lifeMs: maxLifeMs,
                maxLifeMs
            });
        }
    }

    /**
     * Genera la malla fija en espacio de mundo desde (x, y) hasta el lado rival,
     * dispara el vórtice espiral y devuelve las curvas para que la bola elija una.
     */
    public triggerLaunch(x: number, y: number, dirX: number, dirY: number): EntakuLatticeCurve[] {
        const mag = Math.hypot(dirX, dirY) || 1;
        this.launchDirX = dirX / mag;
        this.launchDirY = dirY / mag;
        this.latticeReveal = 0;
        this.latticeCurves = this.buildWorldLattice(x, y, this.launchDirX >= 0 ? 1 : -1);

        this.bursts.push({
            x,
            y,
            dirX: this.launchDirX,
            dirY: this.launchDirY,
            ageMs: 0,
            maxAgeMs: 520
        });

        for (let i = 0; i < 18; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 45 + Math.random() * 125;
            const maxLifeMs = 380 + Math.random() * 320;
            this.dust.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius: 1.6 + Math.random() * 2.2,
                lifeMs: maxLifeMs,
                maxLifeMs
            });
        }

        return this.latticeCurves;
    }

    /** Construye 8 curvas Bézier cúbicas entrecruzadas ocupando el 75% del área vertical. */
    private buildWorldLattice(startX: number, startY: number, forwardDir: 1 | -1): EntakuLatticeCurve[] {
        const minY = BALL_RADIUS + 18;
        const maxY = GAME_HEIGHT - BALL_RADIUS - 18;
        const clampY = (val: number): number => Math.max(minY, Math.min(maxY, val));

        const areaScale = 0.75;
        const centerY = (minY + maxY) * 0.5;
        const scaledHalfSpan = (maxY - minY) * 0.5 * areaScale;
        const laneMinY = centerY - scaledHalfSpan;
        const laneMaxY = centerY + scaledHalfSpan;

        const endX = forwardDir === 1 ? GAME_WIDTH - PADDLE_MARGIN : PADDLE_MARGIN;
        const spanX = endX - startX;
        const curves: EntakuLatticeCurve[] = [];

        for (const family of [-1, 1] as const) {
            for (let i = 0; i < BEAM_COUNT_PER_FAMILY; i++) {
                const frac = i / (BEAM_COUNT_PER_FAMILY - 1); // 0..1
                const laneY = laneMinY + frac * (laneMaxY - laneMinY);
                const arch = family * (95 + (0.5 - Math.abs(frac - 0.5)) * 120) * areaScale;

                // Las 8 curvas parten del punto de rebote en la pared y se cruzan camino al rival.
                const p0: Vec2 = { x: startX, y: clampY(startY) };
                const p1: Vec2 = {
                    x: startX + spanX * 0.34,
                    y: clampY(startY * 0.45 + laneY * 0.55 + arch)
                };
                const p2: Vec2 = {
                    x: startX + spanX * 0.70,
                    y: clampY(laneY - arch * 0.48)
                };
                const p3: Vec2 = {
                    x: endX,
                    y: clampY(laneY)
                };
                curves.push({ p0, p1, p2, p3 });
            }
        }

        return curves;
    }

    /** Actualiza y dibuja según la fase actual de Entaku Shot. */
    public update(
        delta: number,
        phase: EntakuVisualPhase,
        ballX: number,
        ballY: number,
        chargeProgress: number = 0,
        flightProgress: number = 0
    ): void {
        this.elapsedMs += delta;
        this.chargeProgress = Math.max(0, Math.min(1, chargeProgress));
        this.latticeReveal = Math.max(0, Math.min(1, flightProgress));
        const dt = delta / 1000;

        for (let i = this.bursts.length - 1; i >= 0; i--) {
            this.bursts[i].ageMs += delta;
            if (this.bursts[i].ageMs >= this.bursts[i].maxAgeMs) {
                this.bursts.splice(i, 1);
            }
        }

        if (phase === 'launched') {
            this.dustAccumulator += delta;
            while (this.dustAccumulator >= 20) {
                this.dustAccumulator -= 20;
                const spread = (Math.random() - 0.5) * 42;
                const perpX = -this.launchDirY;
                const perpY = this.launchDirX;
                const maxLifeMs = 300 + Math.random() * 240;
                this.dust.push({
                    x: ballX + perpX * spread,
                    y: ballY + perpY * spread,
                    vx: -this.launchDirX * (25 + Math.random() * 45) + perpX * (Math.random() - 0.5) * 26,
                    vy: -this.launchDirY * (25 + Math.random() * 45) + perpY * (Math.random() - 0.5) * 26,
                    radius: 1.2 + Math.random() * 2.0,
                    lifeMs: maxLifeMs,
                    maxLifeMs
                });
            }
        } else {
            this.dustAccumulator = 0;
        }

        for (let i = this.dust.length - 1; i >= 0; i--) {
            const p = this.dust[i];
            p.lifeMs -= delta;
            if (p.lifeMs <= 0) {
                this.dust.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.42, dt);
            p.vy *= Math.pow(0.42, dt);
        }

        if (phase === 'idle' && this.bursts.length === 0 && this.dust.length === 0) {
            this.graphics.clear();
            return;
        }

        const g = this.graphics;
        g.clear();

        if (phase === 'charging') {
            this.drawChargeBallRing(g, ballX, ballY, this.chargeProgress);
        }

        for (const burst of this.bursts) {
            this.drawSpiralVortex(g, burst);
        }

        if (phase === 'launched' && this.latticeCurves.length > 0) {
            this.drawWorldLattice(g, ballX, ballY, this.latticeReveal);
        }

        this.drawDust(g);
    }

    /** Imagen 1: anillo giratorio de múltiples bolas amarillas con neblina luminosa. */
    private drawChargeBallRing(
        g: Phaser.GameObjects.Graphics,
        cx: number,
        cy: number,
        progress: number
    ): void {
        const ringCount = 10;
        const scale = 0.65 + 0.50 * Math.pow(progress, 0.7);
        const radiusX = BALL_RADIUS * 3.1 * scale;
        const radiusY = BALL_RADIUS * 2.0 * scale;
        const spin = this.elapsedMs * (0.008 + 0.014 * progress);
        const tilt = Math.sin(this.elapsedMs * 0.005) * 0.2;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        g.fillStyle(0xffc940, 0.16 + progress * 0.12);
        g.fillEllipse(cx, cy, radiusX * 2.7, radiusY * 2.75);
        g.lineStyle(18, 0xfff5cc, 0.12 + progress * 0.14);
        g.strokeEllipse(cx, cy, radiusX * 2.05, radiusY * 2.05);
        g.lineStyle(8, 0xffe44d, 0.20 + progress * 0.22);
        g.strokeEllipse(cx, cy, radiusX * 2.0, radiusY * 2.0);

        for (let i = 0; i < ringCount; i++) {
            const a = spin + (Math.PI * 2 * i) / ringCount;
            const lx = Math.cos(a) * radiusX;
            const ly = Math.sin(a) * radiusY;
            const px = cx + lx * cosT - ly * sinT;
            const py = cy + lx * sinT + ly * cosT;

            const depth = 0.72 + 0.28 * ((Math.sin(a) + 1) * 0.5);
            const r = BALL_RADIUS * (0.60 + 0.24 * depth);

            g.fillStyle(0xffa500, 0.28 * depth);
            g.fillCircle(px, py, r * 1.42);
            g.fillStyle(0xffe84d, 0.78 * depth);
            g.fillCircle(px, py, r);
            g.fillStyle(0xfffbe0, 0.88 * depth);
            g.fillCircle(px, py, r * 0.5);
        }

        g.fillStyle(0xffa500, 0.30 + progress * 0.22);
        g.fillCircle(cx, cy, BALL_RADIUS * (1.8 + progress * 0.5));
        g.fillStyle(0xffffff, 0.45 + progress * 0.45);
        g.fillCircle(cx, cy, BALL_RADIUS * (0.85 + progress * 0.35));
    }

    /** Imagen 2: abanico en espiral de 8 estelas doradas curvas al salir disparada. */
    private drawSpiralVortex(g: Phaser.GameObjects.Graphics, burst: BurstOrigin): void {
        const progress = burst.ageMs / burst.maxAgeMs;
        const fade = progress < 0.18 ? progress / 0.18 : Math.max(0, 1 - (progress - 0.18) / 0.82);
        if (fade <= 0.02) return;

        const armCount = 8;
        const dirSign = burst.dirX >= 0 ? 1 : -1;
        const baseSpin = this.elapsedMs * 0.008 * dirSign;
        const reach = 32 + 95 * Math.pow(progress, 0.52);
        const sweep = 1.75 * dirSign;
        const steps = 12;

        for (let i = 0; i < armCount; i++) {
            const startAngle = baseSpin + (Math.PI * 2 * i) / armCount;
            const pts: Vec2[] = [];
            for (let s = 0; s <= steps; s++) {
                const u = s / steps;
                const r = 6 + u * reach;
                const ang = startAngle + u * sweep;
                pts.push({
                    x: burst.x + Math.cos(ang) * r,
                    y: burst.y + Math.sin(ang) * r
                });
            }

            for (let s = 1; s < pts.length; s++) {
                const u = s / (pts.length - 1);
                g.lineStyle(5 + u * 5, 0xffa500, fade * (0.10 + u * 0.30));
                g.beginPath();
                g.moveTo(pts[s - 1].x, pts[s - 1].y);
                g.lineTo(pts[s].x, pts[s].y);
                g.strokePath();

                g.lineStyle(2 + u * 2.4, 0xffe84d, fade * (0.20 + u * 0.55));
                g.beginPath();
                g.moveTo(pts[s - 1].x, pts[s - 1].y);
                g.lineTo(pts[s].x, pts[s].y);
                g.strokePath();

                g.lineStyle(1 + u * 1.1, 0xffffff, fade * (0.24 + u * 0.66));
                g.beginPath();
                g.moveTo(pts[s - 1].x, pts[s - 1].y);
                g.lineTo(pts[s].x, pts[s].y);
                g.strokePath();
            }

            const tip = pts[pts.length - 1];
            g.fillStyle(0xffffff, fade * 0.88);
            g.fillCircle(tip.x, tip.y, 2.8);
        }
    }

    /**
     * Imagen 3: dibuja las 8 curvas de la malla en espacio de mundo desde el origen
     * hasta el progreso actual (y las mantiene visibles hasta que se devuelva la bola).
     */
    private drawWorldLattice(
        g: Phaser.GameObjects.Graphics,
        ballX: number,
        ballY: number,
        reveal: number
    ): void {
        const clampedReveal = Math.max(0.08, Math.min(1, reveal));
        const segments = 24;
        const drawCount = Math.max(2, Math.floor(segments * clampedReveal));

        for (const curve of this.latticeCurves) {
            const pts: Vec2[] = [];
            for (let s = 0; s <= drawCount; s++) {
                pts.push(evalEntakuCurve(curve, s / segments));
            }

            g.lineStyle(7, 0xffa500, 0.24);
            g.beginPath();
            g.moveTo(pts[0].x, pts[0].y);
            for (let s = 1; s < pts.length; s++) g.lineTo(pts[s].x, pts[s].y);
            g.strokePath();

            g.lineStyle(2.8, 0xffe84d, 0.62);
            g.beginPath();
            g.moveTo(pts[0].x, pts[0].y);
            for (let s = 1; s < pts.length; s++) g.lineTo(pts[s].x, pts[s].y);
            g.strokePath();

            g.lineStyle(1.1, 0xffffff, 0.68);
            g.beginPath();
            g.moveTo(pts[0].x, pts[0].y);
            for (let s = 1; s < pts.length; s++) g.lineTo(pts[s].x, pts[s].y);
            g.strokePath();

            // Cabeza brillante en la punta de cada curva para simular que la bola se dividió.
            const tip = pts[pts.length - 1];
            g.fillStyle(0xffa500, 0.30);
            g.fillCircle(tip.x, tip.y, BALL_RADIUS * 1.05);
            g.fillStyle(0xffe84d, 0.72);
            g.fillCircle(tip.x, tip.y, BALL_RADIUS * 0.62);
            g.fillStyle(0xffffff, 0.90);
            g.fillCircle(tip.x, tip.y, BALL_RADIUS * 0.32);
        }

        // Halo central intenso sobre la bola real que viaja por una de las curvas.
        g.fillStyle(0xffa500, 0.30);
        g.fillCircle(ballX, ballY, BALL_RADIUS * 2.0);
        g.fillStyle(0xfff099, 0.58);
        g.fillCircle(ballX, ballY, BALL_RADIUS * 1.15);
    }

    private drawDust(g: Phaser.GameObjects.Graphics): void {
        for (const p of this.dust) {
            const t = Math.max(0, p.lifeMs / p.maxLifeMs);
            g.fillStyle(0xffe699, t * 0.78);
            g.fillCircle(p.x, p.y, p.radius * (0.4 + 0.6 * t));
        }
    }

    public clear(): void {
        this.bursts.length = 0;
        this.dust.length = 0;
        this.latticeCurves.length = 0;
        this.dustAccumulator = 0;
        this.chargeProgress = 0;
        this.latticeReveal = 0;
        this.graphics.clear();
    }

    public destroy(): void {
        this.clear();
        this.graphics.destroy();
    }
}
