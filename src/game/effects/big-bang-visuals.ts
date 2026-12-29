import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';
import { BlendModes } from '../utils/phaser-lite';

export type BigBangBurstKind = 'launch' | 'wall' | 'impact';

interface ShockwaveBurst {
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    kind: BigBangBurstKind;
    ageMs: number;
    maxAgeMs: number;
    rotation: number;
    rayScales: number[];
}

interface CosmicSpark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: number;
    lifeMs: number;
    maxLifeMs: number;
}

interface TrailPoint {
    x: number;
    y: number;
}

const MAX_TRAIL_POINTS = 22;

/**
 * Animación cósmica de "Big Bang" (saque de la paleta morada):
 * - `'launch'`: estallido direccional con cono de energía, anillo y chispas violeta/magenta.
 * - Vuelo activo: núcleo supernova pulsante con estrella giratoria de 4 puntas, estela de
 *   plasma cónica y brasas orbitales (se sobrecarga en magenta/oro tras rebotar en pared).
 * - `'wall'`: detonación de supernova (+30% vel.) con múltiples anillos de choque, destello
 *   estelar asimétrico de 10 puntas y metralla cósmica.
 * - `'impact'`: onda pesada de absorción al devolver la bola (-20% vel.).
 */
export class BigBangVisuals {
    private readonly graphics: Phaser.GameObjects.Graphics;
    private readonly trail: TrailPoint[] = [];
    private readonly bursts: ShockwaveBurst[] = [];
    private readonly sparks: CosmicSpark[] = [];
    private elapsedMs = 0;
    private sparkAccumMs = 0;
    private boosted = false;
    private dirty = false;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(5.2);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    public playBurst(x: number, y: number, vx: number, vy: number, kind: BigBangBurstKind): void {
        const mag = Math.hypot(vx, vy) || 1;
        const dirX = vx / mag;
        const dirY = vy / mag;

        if (kind === 'launch') this.boosted = false;
        else if (kind === 'wall') this.boosted = true;
        else if (kind === 'impact') this.boosted = false;

        const rayCount = kind === 'wall' ? 10 : 8;
        const rayScales: number[] = [];
        for (let i = 0; i < rayCount; i++) {
            const base = i % 2 === 0 ? 1.0 : 0.56;
            rayScales.push(base + Math.random() * 0.34);
        }

        const maxAgeMs = kind === 'wall' ? 540 : (kind === 'launch' ? 400 : 340);
        this.bursts.push({
            x,
            y,
            dirX,
            dirY,
            kind,
            ageMs: 0,
            maxAgeMs,
            rotation: Math.random() * Math.PI,
            rayScales,
        });

        const cfg = ABILITIES.PURPLE;
        const palette = kind === 'wall'
            ? [cfg.BIG_BANG_CORE, 0xfde68a, cfg.BIG_BANG_ACCENT, cfg.BIG_BANG_GLOW, cfg.BIG_BANG_COLOR]
            : [cfg.BIG_BANG_CORE, cfg.BIG_BANG_ACCENT, cfg.BIG_BANG_GLOW, cfg.BIG_BANG_COLOR];
        const count = kind === 'wall' ? 24 : 14;
        const baseAngle = Math.atan2(dirY, dirX);

        for (let i = 0; i < count; i++) {
            const angle = kind === 'launch'
                ? baseAngle + (Math.random() - 0.5) * 1.45
                : (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
            const speed = kind === 'wall'
                ? 110 + Math.random() * 240
                : 80 + Math.random() * 175;
            const lifeMs = kind === 'wall' ? 320 + Math.random() * 260 : 220 + Math.random() * 180;
            this.sparks.push({
                x: x + Math.cos(angle) * (BALL_RADIUS * 0.45),
                y: y + Math.sin(angle) * (BALL_RADIUS * 0.45),
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius: kind === 'wall' ? 2.2 + Math.random() * 3.0 : 1.8 + Math.random() * 2.2,
                color: palette[Math.floor(Math.random() * palette.length)],
                lifeMs,
                maxLifeMs: lifeMs,
            });
        }
        this.dirty = true;
    }

    public update(
        delta: number,
        active: boolean,
        ballX: number,
        ballY: number,
        vx: number,
        vy: number,
        boosted: boolean
    ): void {
        this.elapsedMs += delta;
        if (active) this.boosted = boosted;
        const dt = Math.min(0.05, Math.max(0, delta / 1000));

        if (active) {
            this.pushTrailPoint(ballX, ballY);
            const interval = this.boosted ? 12 : 18;
            this.sparkAccumMs += delta;
            while (this.sparkAccumMs >= interval) {
                this.sparkAccumMs -= interval;
                this.spawnTrailSpark(ballX, ballY, vx, vy);
            }
        } else {
            this.sparkAccumMs = 0;
            if (this.trail.length > 0) this.trail.length = 0;
        }

        for (let i = this.bursts.length - 1; i >= 0; i--) {
            this.bursts[i].ageMs += delta;
            if (this.bursts[i].ageMs >= this.bursts[i].maxAgeMs) {
                this.bursts.splice(i, 1);
            }
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const sp = this.sparks[i];
            sp.lifeMs -= delta;
            if (sp.lifeMs <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            const drag = Math.pow(0.18, dt);
            sp.vx *= drag;
            sp.vy *= drag;
        }

        if (!active && this.bursts.length === 0 && this.sparks.length === 0 && this.trail.length === 0) {
            if (this.dirty) {
                this.dirty = false;
                this.graphics.clear();
            }
            return;
        }

        this.dirty = true;
        const g = this.graphics;
        g.clear();

        if (this.trail.length >= 2) this.drawCometTrail(g);
        for (const burst of this.bursts) this.drawBurst(g, burst);
        this.drawSparks(g);
        if (active) this.drawSupernovaCore(g, ballX, ballY);
    }

    private pushTrailPoint(x: number, y: number): void {
        const last = this.trail[this.trail.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 2) return;
        this.trail.push({ x, y });
        if (this.trail.length > MAX_TRAIL_POINTS) {
            this.trail.splice(0, this.trail.length - MAX_TRAIL_POINTS);
        }
    }

    private spawnTrailSpark(ballX: number, ballY: number, vx: number, vy: number): void {
        const mag = Math.hypot(vx, vy) || 1;
        const backX = -vx / mag;
        const backY = -vy / mag;
        const perpX = -backY;
        const perpY = backX;
        const side = (Math.random() - 0.5) * (this.boosted ? 24 : 16);
        const cfg = ABILITIES.PURPLE;
        const color = this.boosted && Math.random() < 0.35
            ? 0xfde68a
            : (Math.random() < 0.5 ? cfg.BIG_BANG_ACCENT : cfg.BIG_BANG_GLOW);
        const lifeMs = 190 + Math.random() * 170;

        this.sparks.push({
            x: ballX + perpX * side + backX * (BALL_RADIUS * 0.6),
            y: ballY + perpY * side + backY * (BALL_RADIUS * 0.6),
            vx: backX * (40 + Math.random() * 75) + perpX * (Math.random() - 0.5) * 40,
            vy: backY * (40 + Math.random() * 75) + perpY * (Math.random() - 0.5) * 40,
            radius: this.boosted ? 1.9 + Math.random() * 1.9 : 1.4 + Math.random() * 1.4,
            color,
            lifeMs,
            maxLifeMs: lifeMs,
        });
    }

    private drawCometTrail(g: Phaser.GameObjects.Graphics): void {
        const cfg = ABILITIES.PURPLE;
        const pts = this.trail;
        const outerColor = this.boosted ? cfg.BIG_BANG_ACCENT : cfg.BIG_BANG_COLOR;
        const midColor = this.boosted ? 0xfde68a : cfg.BIG_BANG_GLOW;
        const widthBoost = this.boosted ? 1.32 : 1.0;

        for (let i = 1; i < pts.length; i++) {
            const t = i / (pts.length - 1);
            const a = pts[i - 1];
            const b = pts[i];
            g.lineStyle((2 + t * 18) * widthBoost, outerColor, 0.08 + t * 0.24);
            g.lineBetween(a.x, a.y, b.x, b.y);
            g.lineStyle((1 + t * 8.5) * widthBoost, midColor, 0.10 + t * 0.44);
            g.lineBetween(a.x, a.y, b.x, b.y);
            g.lineStyle((0.6 + t * 3.5) * widthBoost, cfg.BIG_BANG_CORE, 0.14 + t * 0.66);
            g.lineBetween(a.x, a.y, b.x, b.y);
        }
    }

    private drawBurst(g: Phaser.GameObjects.Graphics, burst: ShockwaveBurst): void {
        const p = Math.min(1, burst.ageMs / burst.maxAgeMs);
        const fade = Math.max(0, 1 - p);
        const cfg = ABILITIES.PURPLE;
        const ease = 1 - Math.pow(1 - p, 2.6);

        if (burst.kind === 'launch') {
            // Cono de choque direccional inicial al golpear el saque.
            const backX = -burst.dirX;
            const backY = -burst.dirY;
            const perpX = -burst.dirY;
            const perpY = burst.dirX;
            const len = 34 + ease * 88;
            const halfW = 14 + ease * 36;
            g.fillStyle(cfg.BIG_BANG_COLOR, fade * 0.34);
            g.beginPath();
            g.moveTo(burst.x + burst.dirX * 10, burst.y + burst.dirY * 10);
            g.lineTo(burst.x + backX * len + perpX * halfW, burst.y + backY * len + perpY * halfW);
            g.lineTo(burst.x + backX * len - perpX * halfW, burst.y + backY * len - perpY * halfW);
            g.closePath();
            g.fillPath();
        }

        const r1 = burst.kind === 'wall' ? 16 + ease * 110 : (burst.kind === 'launch' ? 12 + ease * 62 : 12 + ease * 58);
        g.lineStyle(burst.kind === 'wall' ? 10 * fade + 1 : 6 * fade + 1, cfg.BIG_BANG_COLOR, fade * 0.42);
        g.strokeCircle(burst.x, burst.y, r1);
        g.lineStyle(burst.kind === 'wall' ? 4.5 * fade + 0.8 : 2.8 * fade + 0.6, burst.kind === 'wall' ? cfg.BIG_BANG_ACCENT : cfg.BIG_BANG_GLOW, fade * 0.72);
        g.strokeCircle(burst.x, burst.y, r1 * 0.9);
        g.lineStyle(burst.kind === 'wall' ? 2.2 * fade + 0.5 : 1.4 * fade + 0.4, cfg.BIG_BANG_CORE, fade * 0.88);
        g.strokeCircle(burst.x, burst.y, r1 * 0.82);

        if (burst.kind === 'wall') {
            const r2 = 8 + ease * 72;
            g.lineStyle(3.5 * fade + 0.5, 0xfde68a, fade * 0.75);
            g.strokeCircle(burst.x, burst.y, r2);
            this.drawStarburst(g, burst, 82 * (0.45 + 0.75 * (1 - p * 0.55)), fade, 0xfde68a, cfg.BIG_BANG_ACCENT);
        } else if (burst.kind === 'launch') {
            this.drawStarburst(g, burst, 46 * (0.5 + 0.65 * (1 - p * 0.5)), fade * 0.85, cfg.BIG_BANG_GLOW, cfg.BIG_BANG_ACCENT);
        }
    }

    private drawStarburst(
        g: Phaser.GameObjects.Graphics,
        burst: ShockwaveBurst,
        radius: number,
        alpha: number,
        midColor: number,
        outerColor: number
    ): void {
        const spikes = burst.rayScales.length;
        const inner = radius * 0.24;
        const trace = (scale: number): void => {
            g.beginPath();
            for (let i = 0; i < spikes * 2; i++) {
                const a = burst.rotation + (i * Math.PI) / spikes;
                const r = i % 2 === 0 ? radius * burst.rayScales[i / 2] * scale : inner * scale;
                const px = burst.x + Math.cos(a) * r;
                const py = burst.y + Math.sin(a) * r;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.closePath();
            g.fillPath();
        };

        g.fillStyle(outerColor, alpha * 0.36);
        trace(1.22);
        g.fillStyle(midColor, alpha * 0.68);
        trace(0.9);
        g.fillStyle(ABILITIES.PURPLE.BIG_BANG_CORE, alpha * 0.94);
        trace(0.5);
    }

    private drawSparks(g: Phaser.GameObjects.Graphics): void {
        for (const sp of this.sparks) {
            const t = Math.max(0, sp.lifeMs / sp.maxLifeMs);
            g.fillStyle(sp.color, t * 0.72);
            g.fillCircle(sp.x, sp.y, sp.radius * (0.45 + 0.75 * t));
            g.fillStyle(0xffffff, t * 0.88);
            g.fillCircle(sp.x, sp.y, sp.radius * 0.42 * (0.45 + 0.75 * t));
        }
    }

    private drawSupernovaCore(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
        const cfg = ABILITIES.PURPLE;
        const pulse = Math.sin(this.elapsedMs * 0.025) * 2.5;
        const scale = this.boosted ? 1.28 : 1.0;

        g.fillStyle(0x5b21b6, 0.30);
        g.fillCircle(x, y, BALL_RADIUS * 2.6 * scale + pulse);
        g.fillStyle(this.boosted ? cfg.BIG_BANG_ACCENT : cfg.BIG_BANG_COLOR, 0.48);
        g.fillCircle(x, y, BALL_RADIUS * 1.9 * scale + pulse * 0.6);
        g.fillStyle(this.boosted ? 0xfde68a : cfg.BIG_BANG_GLOW, 0.74);
        g.fillCircle(x, y, BALL_RADIUS * 1.32 * scale);
        g.fillStyle(cfg.BIG_BANG_CORE, 0.95);
        g.fillCircle(x, y, BALL_RADIUS * 0.92);

        // Estrella giratoria de 4 puntas alrededor del núcleo cósmico.
        const spin = this.elapsedMs * (this.boosted ? 0.011 : 0.007);
        const flareR = BALL_RADIUS * (this.boosted ? 2.55 : 2.0) + pulse * 0.7;
        g.lineStyle(this.boosted ? 2.4 : 1.8, this.boosted ? 0xfde68a : cfg.BIG_BANG_ACCENT, 0.82);
        for (let i = 0; i < 4; i++) {
            const a = spin + (i * Math.PI) / 2;
            g.lineBetween(
                x + Math.cos(a) * (BALL_RADIUS * 0.5),
                y + Math.sin(a) * (BALL_RADIUS * 0.5),
                x + Math.cos(a) * flareR,
                y + Math.sin(a) * flareR
            );
        }
    }

    public clear(): void {
        this.trail.length = 0;
        this.bursts.length = 0;
        this.sparks.length = 0;
        this.sparkAccumMs = 0;
        this.boosted = false;
        if (this.dirty) {
            this.dirty = false;
            this.graphics.clear();
        }
    }

    public destroy(): void {
        this.clear();
        this.graphics.destroy();
    }
}
