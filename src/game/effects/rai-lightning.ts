import { PADDLE_HEIGHT } from '../config/gameplay';

export interface LightningBolt {
    x: number;
    y: number;
    lifeMs: number;
    maxLifeMs: number;
    ageMs: number;
    side: -1 | 1;
    seed: number;
}

export interface RaiTrailPoint {
    x: number;
    y: number;
    ageMs: number;
    maxAgeMs: number;
}

interface Vec2 {
    x: number;
    y: number;
}

interface ArcDef {
    p0: Vec2;
    p1: Vec2;
    p2: Vec2;
    p3: Vec2;
    maxWidth: number;
    sway: number;
    secondary?: boolean;
}

/**
 * Renderizador visual de Rai (paletas negra y blanca):
 * - Arcos eléctricos curvos y fluidos para teletransporte e impacto (sin puntas rígidas).
 * - Trayectoria de rayo continua con núcleo de plasma, filamentos eléctricos y bifurcaciones.
 */
export class RaiLightningRenderer {
    /** Dibuja todos los arcos de teletransporte/impacto y la trayectoria del rayo. */
    public draw(
        g: Phaser.GameObjects.Graphics,
        bolts: readonly LightningBolt[],
        trail: readonly RaiTrailPoint[],
        elapsedMs: number
    ): void {
        g.clear();

        if (trail.length >= 2) {
            this.drawLightningTrail(g, trail, elapsedMs);
        }

        for (const bolt of bolts) {
            this.drawBolt(g, bolt);
        }
    }

    // ── Arcos curvos de teletransporte / impacto ─────────────────────────

    private drawBolt(g: Phaser.GameObjects.Graphics, bolt: LightningBolt): void {
        const progressLife = Math.max(0, bolt.lifeMs / bolt.maxLifeMs);
        const fade = Math.min(1, progressLife * 1.8);
        const reveal = Math.min(1, bolt.ageMs / 130);
        const appear = Math.max(0, 1 - bolt.ageMs / 110);

        if (appear > 0) {
            g.fillStyle(0xffffff, appear * 0.85);
            g.fillCircle(bolt.x, bolt.y, 9 + 16 * appear);
            g.fillStyle(0x66eaff, appear * 0.35);
            g.fillCircle(bolt.x, bolt.y, 24 + 20 * appear);
        }

        const arcs = this.buildCurvedArcs(bolt);
        const bucket = Math.floor(bolt.ageMs / 45);

        for (let i = 0; i < arcs.length; i++) {
            this.drawSmoothArcRibbon(g, arcs[i], reveal, fade, bolt.seed + i * 31, bucket);
        }

        // Acumulación de energía / charco brillante en la base de la paleta.
        const puddleAlpha = fade * 0.35;
        g.fillStyle(0x2a6bff, puddleAlpha * 0.5);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 10, 56, 15);
        g.fillStyle(0x66eaff, puddleAlpha);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 8, 32, 9);
        g.fillStyle(0xffffff, puddleAlpha * 0.9);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 7, 15, 5);

        // Núcleo suave en el punto de convergencia.
        g.fillStyle(0x66eaff, fade * 0.25);
        g.fillCircle(bolt.x, bolt.y, 18);
        g.fillStyle(0xffffff, fade * 0.75);
        g.fillCircle(bolt.x, bolt.y, 5);
    }

    private buildCurvedArcs(bolt: LightningBolt): ArcDef[] {
        const sx = bolt.side;
        const x = bolt.x;
        const y = bolt.y;
        const hh = PADDLE_HEIGHT / 2 + 16;
        const bucket = Math.floor(bolt.ageMs / 55);
        const n1 = this.noise(bolt.seed, 1, bucket);
        const n2 = this.noise(bolt.seed, 2, bucket);

        return [
            // 1) Arco superior amplio en curva S fluida.
            {
                p0: { x: x + 82 * sx, y: y - hh - 22 },
                p1: { x: x + (22 + n1 * 8) * sx, y: y - hh - 54 + n2 * 6 },
                p2: { x: x + (52 - n2 * 8) * sx, y: y - 12 + n1 * 6 },
                p3: { x: x - 6 * sx, y: y - 2 },
                maxWidth: 20,
                sway: 6
            },
            // 2) Rama descendente curva hacia el centro.
            {
                p0: { x: x + 44 * sx, y: y - hh },
                p1: { x: x + (64 + n2 * 6) * sx, y: y - 18 },
                p2: { x: x + (12 + n1 * 6) * sx, y: y + 8 },
                p3: { x: x - 10 * sx, y: y + 18 },
                maxWidth: 16,
                sway: 5
            },
            // 3) Estela inferior amplia que envuelve hacia la base.
            {
                p0: { x: x + 56 * sx, y: y + 2 },
                p1: { x: x + (48 + n1 * 6) * sx, y: y + hh + 26 },
                p2: { x: x - (8 + n2 * 5) * sx, y: y + hh - 10 },
                p3: { x: x - 2 * sx, y: y + hh + 10 },
                maxWidth: 22,
                sway: 5
            },
            // 4) Filamento secundario superior curvo.
            {
                p0: { x: x + 52 * sx, y: y - hh - 8 },
                p1: { x: x + 72 * sx, y: y - 26 + n1 * 5 },
                p2: { x: x + 28 * sx, y: y - 18 - n2 * 5 },
                p3: { x: x + 10 * sx, y: y - 6 },
                maxWidth: 7,
                sway: 3.5,
                secondary: true
            },
            // 5) Filamento secundario inferior curvo.
            {
                p0: { x: x + 34 * sx, y: y - 6 },
                p1: { x: x + 22 * sx, y: y + 12 + n2 * 4 },
                p2: { x: x + 2 * sx, y: y + 22 },
                p3: { x: x - 14 * sx, y: y + 28 },
                maxWidth: 6,
                sway: 3,
                secondary: true
            },
            // 6) Chispa curva exterior.
            {
                p0: { x: x + 74 * sx, y: y - hh + 8 },
                p1: { x: x + 48 * sx, y: y - hh - 12 + n1 * 4 },
                p2: { x: x + 26 * sx, y: y - 26 },
                p3: { x: x + 16 * sx, y: y - 16 },
                maxWidth: 5.5,
                sway: 3,
                secondary: true
            }
        ];
    }

    /**
     * Dibuja una cinta curva suave (sin ruido por vértice que genere puntas).
     * Usa una ondulación armónica continua para mantener el efecto eléctrico orgánico.
     */
    private drawSmoothArcRibbon(
        g: Phaser.GameObjects.Graphics,
        arc: ArcDef,
        reveal: number,
        fade: number,
        seed: number,
        bucket: number
    ): void {
        const segments = arc.secondary ? 26 : 38;
        const count = Math.max(2, Math.floor(segments * reveal));
        const phaseOffset = this.noise(seed, 5, bucket) * Math.PI;

        const points: Vec2[] = [];
        for (let i = 0; i <= count; i++) {
            const t = i / segments;
            points.push(this.cubic(arc.p0, arc.p1, arc.p2, arc.p3, t));
        }
        if (points.length < 2) return;

        const left: Vec2[] = [];
        const right: Vec2[] = [];

        for (let i = 0; i < points.length; i++) {
            const t = i / segments;
            const p = points[i];
            const prev = points[Math.max(0, i - 1)];
            const next = points[Math.min(points.length - 1, i + 1)];
            const dx = next.x - prev.x;
            const dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            // Perfil suave y redondeado en los extremos (sin puntas agresivas).
            const sinProfile = Math.sin(Math.PI * Math.min(1, t));
            const widthProfile = Math.pow(Math.max(0, sinProfile), 0.72);
            const baseW = arc.maxWidth * widthProfile * (arc.secondary ? 0.85 : 1);

            // Ondulación suave de baja frecuencia a lo largo de la curva.
            const wave = Math.sin(t * Math.PI * 3 + phaseOffset) * arc.sway * sinProfile;
            const centerX = p.x + nx * wave;
            const centerY = p.y + ny * wave;

            const halfW = Math.max(0.5, baseW * 0.5);
            left.push({ x: centerX + nx * halfW, y: centerY + ny * halfW });
            right.push({ x: centerX - nx * halfW, y: centerY - ny * halfW });
        }

        const alphaBase = (arc.secondary ? 0.30 : 0.52) * fade;
        this.fillRibbon(g, left, right, 1.0, 0x1f4fff, alphaBase * 0.45);
        this.fillRibbon(g, left, right, 0.60, 0x35e9ff, alphaBase * 0.78);
        this.fillRibbon(g, left, right, 0.26, 0xffffff, alphaBase * 1.1);
    }

    // ── Trayectoria eléctrica del Rai Shot ───────────────────────────────

    private drawLightningTrail(
        g: Phaser.GameObjects.Graphics,
        trail: readonly RaiTrailPoint[],
        elapsedMs: number
    ): void {
        // Suavizar la trayectoria con puntos medios cuadráticos para garantizar curvas limpias.
        const smooth = this.buildSmoothSpline(trail);
        const total = smooth.length;
        if (total < 2) return;

        // 1) Haz principal curvo en 3 pasadas (halo azul, cuerpo cian, núcleo blanco).
        for (let i = 1; i < total; i++) {
            const t = i / (total - 1);
            const life = Math.max(0, 1 - smooth[i].ageMs / smooth[i].maxAgeMs);
            const fade = Math.pow(t, 0.85) * life;
            if (fade <= 0.02) continue;

            const p0 = smooth[i - 1];
            const p1 = smooth[i];

            g.lineStyle(6 + t * 14, 0x1f4fff, 0.10 + fade * 0.34);
            g.beginPath();
            g.moveTo(p0.x, p0.y);
            g.lineTo(p1.x, p1.y);
            g.strokePath();

            g.lineStyle(2.5 + t * 6.5, 0x00ffff, 0.20 + fade * 0.62);
            g.beginPath();
            g.moveTo(p0.x, p0.y);
            g.lineTo(p1.x, p1.y);
            g.strokePath();

            g.lineStyle(1.2 + t * 2.6, 0xffffff, 0.30 + fade * 0.70);
            g.beginPath();
            g.moveTo(p0.x, p0.y);
            g.lineTo(p1.x, p1.y);
            g.strokePath();
        }

        // 2) Filamentos eléctricos serpenteantes alrededor de la curva principal.
        const flickerBucket = Math.floor(elapsedMs / 42);
        this.drawOrbitingFilament(g, smooth, flickerBucket, 1, 0x35e9ff, 0.72);
        this.drawOrbitingFilament(g, smooth, flickerBucket + 17, -1, 0xffffff, 0.55);

        // 3) Bifurcaciones tipo rayo saliendo desde la estela.
        this.drawLightningForks(g, smooth, flickerBucket);

        // 4) Corona eléctrica en la cabeza (posición actual de la bola).
        const head = smooth[total - 1];
        g.fillStyle(0x1f4fff, 0.28);
        g.fillCircle(head.x, head.y, 24);
        g.fillStyle(0x35e9ff, 0.45);
        g.fillCircle(head.x, head.y, 14);
        g.fillStyle(0xffffff, 0.85);
        g.fillCircle(head.x, head.y, 6.5);
    }

    private drawOrbitingFilament(
        g: Phaser.GameObjects.Graphics,
        smooth: readonly RaiTrailPoint[],
        bucket: number,
        polarity: -1 | 1,
        color: number,
        maxAlpha: number
    ): void {
        const total = smooth.length;
        if (total < 3) return;

        const phase = this.noise(41, polarity, bucket) * Math.PI * 2;
        const pts: Array<Vec2 & { alpha: number }> = [];

        for (let i = 0; i < total; i++) {
            const t = i / (total - 1);
            const p = smooth[i];
            const prev = smooth[Math.max(0, i - 1)];
            const next = smooth[Math.min(total - 1, i + 1)];
            const dx = next.x - prev.x;
            const dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            const amp = (4 + 12 * Math.sin(Math.PI * t)) * polarity;
            const wave = Math.sin(t * Math.PI * 5 + phase) * amp
                + this.noise(93, i, bucket) * 2.5 * t;

            const life = Math.max(0, 1 - p.ageMs / p.maxAgeMs);
            pts.push({
                x: p.x + nx * wave,
                y: p.y + ny * wave,
                alpha: Math.pow(t, 0.9) * life * maxAlpha
            });
        }

        for (let i = 1; i < pts.length; i++) {
            const a = pts[i].alpha;
            if (a <= 0.03) continue;
            g.lineStyle(1.4 + (i / pts.length) * 1.8, color, a);
            g.beginPath();
            g.moveTo(pts[i - 1].x, pts[i - 1].y);
            g.lineTo(pts[i].x, pts[i].y);
            g.strokePath();
        }
    }

    private drawLightningForks(
        g: Phaser.GameObjects.Graphics,
        smooth: readonly RaiTrailPoint[],
        bucket: number
    ): void {
        const total = smooth.length;
        if (total < 6) return;

        const step = Math.max(5, Math.floor(total / 4));
        for (let i = step; i < total - 2; i += step) {
            const p = smooth[i];
            const prev = smooth[i - 1];
            const life = Math.max(0, 1 - p.ageMs / p.maxAgeMs);
            const t = i / (total - 1);
            const alpha = t * life;
            if (alpha <= 0.12) continue;

            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            const baseAngle = Math.atan2(dy, dx);
            const side = this.noise(17, i, bucket) >= 0 ? 1 : -1;
            const forkAngle = baseAngle + side * (0.65 + Math.abs(this.noise(29, i, bucket)) * 0.55);
            const forkLen = 18 + 20 * t;

            // Curva cuadrática para la bifurcación del rayo.
            const midAngle = forkAngle + side * 0.25;
            const ctrl: Vec2 = {
                x: p.x + Math.cos(midAngle) * (forkLen * 0.55),
                y: p.y + Math.sin(midAngle) * (forkLen * 0.55)
            };
            const end: Vec2 = {
                x: p.x + Math.cos(forkAngle) * forkLen,
                y: p.y + Math.sin(forkAngle) * forkLen
            };

            const subSteps = 6;
            const forkPts: Vec2[] = [];
            for (let s = 0; s <= subSteps; s++) {
                const u = s / subSteps;
                const inv = 1 - u;
                forkPts.push({
                    x: inv * inv * p.x + 2 * inv * u * ctrl.x + u * u * end.x,
                    y: inv * inv * p.y + 2 * inv * u * ctrl.y + u * u * end.y
                });
            }

            g.lineStyle(3.2, 0x00ffff, alpha * 0.55);
            g.beginPath();
            g.moveTo(forkPts[0].x, forkPts[0].y);
            for (let k = 1; k < forkPts.length; k++) g.lineTo(forkPts[k].x, forkPts[k].y);
            g.strokePath();

            g.lineStyle(1.3, 0xffffff, alpha * 0.85);
            g.beginPath();
            g.moveTo(forkPts[0].x, forkPts[0].y);
            for (let k = 1; k < forkPts.length; k++) g.lineTo(forkPts[k].x, forkPts[k].y);
            g.strokePath();
        }
    }

    /** Subdivide puntos de trayectoria mediante curvas cuadráticas de punto medio. */
    private buildSmoothSpline(trail: readonly RaiTrailPoint[]): RaiTrailPoint[] {
        if (trail.length <= 2) return [...trail];

        const out: RaiTrailPoint[] = [trail[0]];
        for (let i = 1; i < trail.length - 1; i++) {
            const p0 = trail[i - 1];
            const p1 = trail[i];
            const p2 = trail[i + 1];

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
                    y: inv * inv * m0y + 2 * inv * t * p1.y + t * t * m1y,
                    ageMs: p1.ageMs,
                    maxAgeMs: p1.maxAgeMs
                });
            }
        }
        out.push(trail[trail.length - 1]);
        return out;
    }

    private fillRibbon(
        g: Phaser.GameObjects.Graphics,
        left: readonly Vec2[],
        right: readonly Vec2[],
        scale: number,
        color: number,
        alpha: number
    ): void {
        if (left.length < 2 || alpha <= 0.01) return;
        const a = Math.min(1, alpha);

        g.fillStyle(color, a);
        g.beginPath();
        if (scale === 1.0) {
            g.moveTo(left[0].x, left[0].y);
            for (let i = 1; i < left.length; i++) g.lineTo(left[i].x, left[i].y);
            for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i].x, right[i].y);
        } else {
            const mid0x = (left[0].x + right[0].x) * 0.5;
            const mid0y = (left[0].y + right[0].y) * 0.5;
            g.moveTo(mid0x + (left[0].x - mid0x) * scale, mid0y + (left[0].y - mid0y) * scale);
            for (let i = 1; i < left.length; i++) {
                const mx = (left[i].x + right[i].x) * 0.5;
                const my = (left[i].y + right[i].y) * 0.5;
                g.lineTo(mx + (left[i].x - mx) * scale, my + (left[i].y - my) * scale);
            }
            for (let i = right.length - 1; i >= 0; i--) {
                const mx = (left[i].x + right[i].x) * 0.5;
                const my = (left[i].y + right[i].y) * 0.5;
                g.lineTo(mx + (right[i].x - mx) * scale, my + (right[i].y - my) * scale);
            }
        }
        g.closePath();
        g.fillPath();
    }

    private cubic(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
        const inv = 1 - t;
        const it2 = inv * inv;
        const t2 = t * t;
        return {
            x: inv * it2 * p0.x + 3 * it2 * t * p1.x + 3 * inv * t2 * p2.x + t2 * t * p3.x,
            y: inv * it2 * p0.y + 3 * it2 * t * p1.y + 3 * inv * t2 * p2.y + t2 * t * p3.y
        };
    }

    private noise(seed: number, index: number, bucket: number): number {
        const n = Math.sin(seed * 12.9898 + index * 78.233 + bucket * 37.719) * 43758.5453;
        return (n - Math.floor(n)) * 2 - 1;
    }
}
