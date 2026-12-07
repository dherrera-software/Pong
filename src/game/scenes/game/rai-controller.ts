import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { PADDLE_HEIGHT, GAME_WIDTH, GAME_HEIGHT, PADDLE_MARGIN, BALL_MAX_SPEED, BALL_RADIUS, SUDDEN_DEATH_MAX_SPEED } from '../../config/gameplay';

interface LightningBolt {
    x: number;
    y: number;
    lifeMs: number;
    maxLifeMs: number;
    ageMs: number;
    side: -1 | 1;
    seed: number;
}

interface ArcDef {
    p0: { x: number; y: number };
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    p3: { x: number; y: number };
    maxWidth: number;
    jitter: number;
    secondary?: boolean;
}

/**
 * Controlador visual del Rai (paletas negra y blanca):
 * - Teletransporte vertical (espejo respecto al centro).
 * - Efecto de rayo/energía azul-blanca estilo remolino eléctrico.
 * - Trayectoria eléctrica del Rai Shot mientras la bola viaja potenciada.
 */
export class RaiController {
    private readonly lightning: Phaser.GameObjects.Graphics;
    private bolts: LightningBolt[] = [];
    private trailAccumulator = 0;
    private raiPhase = 0;
    private raiFlipMs = 0;
    private raiDirY: 1 | -1 = 1;
    private raiBaseVx = 0;
    private raiBaseVy = 0;
    private raiSpeed = 0;
    private maxVelocityRaised = false;

    constructor(private readonly scene: GameScene) {
        this.lightning = scene.add.graphics();
        this.lightning.setDepth(4.8);
        this.lightning.setBlendMode(1); // ADD
    }

    /**
     * Teletransporte Rai: espejo vertical respecto al centro del campo.
     * @param isOwner indica qué jugador(es) controla(n) la paleta a teletransportar.
     * @param player jugador concreto; si se omite se evalúan ambos lados.
     */
    public teleportRai(isOwner: (player: 1 | 2) => boolean, player?: 1 | 2): void {
        const s = this.scene;
        const duration = ABILITIES.BLACK.RAI_LIGHTNING_DURATION_MS;
        const halfH = PADDLE_HEIGHT / 2;

        const targets: Array<{ paddle: Phaser.Physics.Arcade.Image; player: 1 | 2 }> = [];
        if ((player === undefined || player === 1) && isOwner(1)) {
            targets.push({ paddle: s.leftPaddle, player: 1 });
        }
        if ((player === undefined || player === 2) && isOwner(2)) {
            targets.push({ paddle: s.rightPaddle, player: 2 });
        }

        for (const t of targets) {
            const currentY = t.paddle.y;
            const targetY = GAME_HEIGHT - currentY;

            t.paddle.x = Math.min(GAME_WIDTH - PADDLE_MARGIN, Math.max(PADDLE_MARGIN, t.paddle.x));
            t.paddle.setY(Math.min(GAME_HEIGHT - halfH, Math.max(halfH, targetY)));

            const body = t.paddle.body as Phaser.Physics.Arcade.Body;
            body.setVelocityX(0);
            body.setVelocityY(0);

            this.spawnBolt(t.paddle.x, t.paddle.y, duration, t.player === 1 ? 1 : -1);
        }

        s.cameras.main.shake(70, 0.002);
    }

    /** Efecto visual del Rai Shot en el impacto inicial. */
    public playRaiShotEffect(x: number, y: number): void {
        const duration = ABILITIES.BLACK.RAI_LIGHTNING_DURATION_MS;
        this.spawnBolt(x, y, duration, 1);
        this.spawnBolt(x + 6, y - 8, Math.floor(duration * 0.75), -1);
        this.scene.cameras.main.shake(90, 0.003);

        // Capturar dirección base para la trayectoria eléctrica.
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
        this.raiBaseVx = body.velocity.x;
        this.raiBaseVy = body.velocity.y;
        this.raiSpeed = Math.max(1, Math.hypot(this.raiBaseVx, this.raiBaseVy));
        // Permitir que el boost de Rai supere el tope normal durante el tiro.
        body.setMaxVelocity(Math.max(this.raiSpeed * 1.2, 2500), Math.max(this.raiSpeed * 1.2, 2500));
        this.maxVelocityRaised = true;
        this.raiPhase = 0;
        this.raiFlipMs = 0;
        this.raiDirY = this.raiBaseVy >= 0 ? 1 : -1;
    }

    private spawnBolt(x: number, y: number, duration: number, side: -1 | 1): void {
        this.bolts.push({
            x,
            y,
            lifeMs: duration,
            maxLifeMs: duration,
            ageMs: 0,
            side,
            seed: Math.floor(Math.random() * 10000)
        });
    }

    public update(delta: number): void {
        const s = this.scene;
        const raiEnabled = s.blackAbilities.isEnabled() || (s.randomWhiteManager?.isEnabled() ?? false);
        if (s.isGameOver || s.isPaused || s.isCountdown || !raiEnabled) {
            this.restoreMaxVelocity();
            this.clearBolts();
            return;
        }

        // Mientras el Rai Shot está activo, generar remolinos de rayo en la trayectoria de la bola.
        const raiShotActive = s.blackAbilities.isRaiShotActive()
            || (s.randomWhiteManager?.isRaiShotActive() ?? false);
        if (raiShotActive && !s.isServing) {
            this.updateRaiTrajectory(delta);

            this.trailAccumulator += delta;
            while (this.trailAccumulator >= 70) {
                this.trailAccumulator -= 70;
                const side: -1 | 1 = this.bolts.length % 2 === 0 ? 1 : -1;
                this.spawnBolt(s.ball.x, s.ball.y, 420, side);
            }
        } else {
            this.restoreMaxVelocity();
            this.trailAccumulator = 0;
        }

        for (let i = this.bolts.length - 1; i >= 0; i--) {
            this.bolts[i].lifeMs -= delta;
            this.bolts[i].ageMs += delta;
            if (this.bolts[i].lifeMs <= 0) this.bolts.splice(i, 1);
        }

        if (this.bolts.length > 0) this.drawLightning();
        else this.lightning.clear();
    }

    /**
     * Trayectoria eléctrica del Rai Shot: zigzag agudo tipo rayo mientras avanza.
     */
    private updateRaiTrajectory(delta: number): void {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        if (this.raiSpeed <= 0) return;

        this.raiPhase += delta;
        this.raiFlipMs += delta;

        // Cambio brusco de dirección vertical para simular zigzag eléctrico.
        if (this.raiFlipMs >= 85) {
            this.raiFlipMs = 0;
            this.raiDirY = this.raiDirY === 1 ? -1 : 1;
        }

        const forwardDir: 1 | -1 = this.raiBaseVx >= 0 ? 1 : -1;
        // Usar la velocidad capturada (incluye boost) para que el aumento se sienta.
        const forwardSpeed = Math.max(1, this.raiSpeed);
        // Curvas mucho más fuertes: componente vertical dominante.
        const vertical = this.raiDirY * forwardSpeed * 1.35;
        // Jitter horizontal leve para sensación eléctrica.
        const jitterX = Math.sin(this.raiPhase * 0.06) * forwardSpeed * 0.10;

        let vx = forwardDir * Math.max(120, forwardSpeed * 0.45) + jitterX;
        let vy = vertical;

        // Seguridad de bordes: si va a salir, invertir vertical.
        const nextY = s.ball.y + (vy * delta) / 1000;
        if ((nextY <= BALL_RADIUS && vy < 0) || (nextY >= GAME_HEIGHT - BALL_RADIUS && vy > 0)) {
            vy = -vy;
            this.raiDirY = vy >= 0 ? 1 : -1;
        }

        // Mantener magnitud aproximada.
        const mag = Math.max(1, Math.hypot(vx, vy));
        const scale = forwardSpeed / mag;
        vx *= scale;
        vy *= scale;

        body.setVelocity(vx, vy);
    }

    private drawLightning(): void {
        const g = this.lightning;
        g.clear();

        for (const bolt of this.bolts) {
            this.drawBolt(g, bolt);
        }
    }

    private drawBolt(g: Phaser.GameObjects.Graphics, bolt: LightningBolt): void {
        const progressLife = Math.max(0, bolt.lifeMs / bolt.maxLifeMs);
        const fade = Math.min(1, progressLife * 1.8); // fade out suave al final
        const reveal = Math.min(1, bolt.ageMs / 150);  // crece desde origen en ~0.15s
        const appear = Math.max(0, 1 - bolt.ageMs / 120); // flash inicial

        // Destello en punto de convergencia al aparecer.
        if (appear > 0) {
            g.fillStyle(0xffffff, appear * 0.9);
            g.fillCircle(bolt.x, bolt.y, 10 + 18 * appear);
            g.fillStyle(0x88ffff, appear * 0.35);
            g.fillCircle(bolt.x, bolt.y, 26 + 20 * appear);
        }

        const arcs = this.buildArcs(bolt);
        const noiseBucket = Math.floor(bolt.ageMs / 50); // regenera ruido cada ~2-3 frames

        for (const arc of arcs) {
            this.drawArcRibbon(g, arc, reveal, fade, bolt.seed, noiseBucket);
        }

        // Acumulación de energía / charco brillante en la base.
        const puddleAlpha = fade * 0.35;
        g.fillStyle(0x2a6bff, puddleAlpha * 0.5);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 10, 58, 16);
        g.fillStyle(0x66eaff, puddleAlpha);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 8, 34, 9);
        g.fillStyle(0xffffff, puddleAlpha * 0.9);
        g.fillEllipse(bolt.x, bolt.y + PADDLE_HEIGHT / 2 + 7, 16, 5);

        // Núcleo en el punto de convergencia.
        g.fillStyle(0x66eaff, fade * 0.25);
        g.fillCircle(bolt.x, bolt.y, 20);
        g.fillStyle(0xffffff, fade * 0.75);
        g.fillCircle(bolt.x, bolt.y, 5);
    }

    private buildArcs(bolt: LightningBolt): ArcDef[] {
        const sx = bolt.side; // espejo horizontal
        const x = bolt.x;
        const y = bolt.y;
        const hh = PADDLE_HEIGHT / 2 + 16;

        // 3 arcos principales + secundarios (coordenadas relativas, espejo por side)
        const arcs: ArcDef[] = [
            // 1) Arco superior: grande, con lazo hacia dentro.
            {
                p0: { x: x + 86 * sx, y: y - hh - 26 },
                p1: { x: x + 18 * sx, y: y - hh - 52 },
                p2: { x: x + 54 * sx, y: y - 10 },
                p3: { x: x - 6 * sx, y: y - 2 },
                maxWidth: 26,
                jitter: 14
            },
            // 2) Rama descendente: sale hacia el centro y se bifurca.
            {
                p0: { x: x + 44 * sx, y: y - hh - 2 },
                p1: { x: x + 62 * sx, y: y - 18 },
                p2: { x: x + 10 * sx, y: y + 8 },
                p3: { x: x - 10 * sx, y: y + 18 },
                maxWidth: 20,
                jitter: 12
            },
            // 3) Estela inferior: la más ancha, termina en charco brillante.
            {
                p0: { x: x + 58 * sx, y: y + 2 },
                p1: { x: x + 46 * sx, y: y + hh + 28 },
                p2: { x: x - 10 * sx, y: y + hh - 10 },
                p3: { x: x - 2 * sx, y: y + hh + 10 },
                maxWidth: 30,
                jitter: 11
            },
            // Secundario fino 1 (bifurcación del arco superior)
            {
                p0: { x: x + 52 * sx, y: y - hh - 8 },
                p1: { x: x + 70 * sx, y: y - 26 },
                p2: { x: x + 30 * sx, y: y - 18 },
                p3: { x: x + 12 * sx, y: y - 6 },
                maxWidth: 8,
                jitter: 8,
                secondary: true
            },
            // Secundario fino 2
            {
                p0: { x: x + 34 * sx, y: y - 6 },
                p1: { x: x + 20 * sx, y: y + 10 },
                p2: { x: x + 4 * sx, y: y + 20 },
                p3: { x: x - 14 * sx, y: y + 28 },
                maxWidth: 7,
                jitter: 7,
                secondary: true
            },
            // Secundario fino 3 (chispa superior)
            {
                p0: { x: x + 74 * sx, y: y - hh + 8 },
                p1: { x: x + 48 * sx, y: y - hh - 10 },
                p2: { x: x + 28 * sx, y: y - 24 },
                p3: { x: x + 18 * sx, y: y - 18 },
                maxWidth: 6,
                jitter: 9,
                secondary: true
            }
        ];

        return arcs;
    }

    private drawArcRibbon(
        g: Phaser.GameObjects.Graphics,
        arc: ArcDef,
        reveal: number,
        fade: number,
        seed: number,
        noiseBucket: number
    ): void {
        const segments = arc.secondary ? 28 : 44;
        const count = Math.max(2, Math.floor(segments * reveal));

        // Muestrear curva Bézier cúbica
        const points: Array<{ x: number; y: number }> = [];
        for (let i = 0; i <= count; i++) {
            const t = i / segments;
            points.push(this.cubic(arc.p0, arc.p1, arc.p2, arc.p3, t));
        }
        if (points.length < 2) return;

        // Construir cinta con grosor variable + ruido eléctrico en normales
        const left: Array<{ x: number; y: number }> = [];
        const right: Array<{ x: number; y: number }> = [];

        for (let i = 0; i < points.length; i++) {
            const t = i / segments;
            const p = points[i];
            const prev = points[Math.max(0, i - 1)];
            const next = points[Math.min(points.length - 1, i + 1)];
            const dx = next.x - prev.x;
            const dy = next.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            // Normal
            const nx = -dy / len;
            const ny = dx / len;

            // Grosor: sube hasta ~0.4 y baja a 0 al final (sin(pi*t)).
            const widthProfile = Math.sin(Math.PI * Math.min(1, t / 0.98));
            const baseW = arc.maxWidth * widthProfile * (arc.secondary ? 0.8 : 1);

            // Ruido eléctrico regenerado por buckets (parpadeo).
            const noise = this.noise(seed, i, noiseBucket) * arc.jitter * (0.4 + 0.6 * (1 - t));
            const noise2 = this.noise(seed + 77, i, noiseBucket) * arc.jitter * 0.35;

            const wL = Math.max(0, baseW / 2 + noise);
            const wR = Math.max(0, baseW / 2 - noise2);

            left.push({ x: p.x + nx * wL, y: p.y + ny * wL });
            right.push({ x: p.x - nx * wR, y: p.y - ny * wR });
        }

        const alphaBase = (arc.secondary ? 0.28 : 0.5) * fade;

        // 3 pasadas: azul ancho, cian 60%, blanco 25%
        this.fillRibbon(g, left, right, 1.0, 0x1f4fff, alphaBase * 0.45);
        this.fillRibbon(g, left, right, 0.60, 0x35e9ff, alphaBase * 0.75);
        this.fillRibbon(g, left, right, 0.25, 0xffffff, alphaBase * 1.1);
    }

    private fillRibbon(
        g: Phaser.GameObjects.Graphics,
        left: Array<{ x: number; y: number }>,
        right: Array<{ x: number; y: number }>,
        scale: number,
        color: number,
        alpha: number
    ): void {
        if (left.length < 2 || alpha <= 0.01) return;
        const a = Math.min(1, alpha);

        // Escalar alrededor de la línea central para simular pasadas más finas.
        const lPts = left;
        const rPts = right;
        if (scale === 1.0) {
            g.fillStyle(color, a);
            g.beginPath();
            g.moveTo(lPts[0].x, lPts[0].y);
            for (let i = 1; i < lPts.length; i++) g.lineTo(lPts[i].x, lPts[i].y);
            for (let i = rPts.length - 1; i >= 0; i--) g.lineTo(rPts[i].x, rPts[i].y);
            g.closePath();
            g.fillPath();
            return;
        }

        // Interpolar hacia el centro para pasadas internas.
        g.fillStyle(color, a);
        g.beginPath();
        const mid0x = (lPts[0].x + rPts[0].x) / 2;
        const mid0y = (lPts[0].y + rPts[0].y) / 2;
        g.moveTo(mid0x + (lPts[0].x - mid0x) * scale, mid0y + (lPts[0].y - mid0y) * scale);
        for (let i = 1; i < lPts.length; i++) {
            const mx = (lPts[i].x + rPts[i].x) / 2;
            const my = (lPts[i].y + rPts[i].y) / 2;
            g.lineTo(mx + (lPts[i].x - mx) * scale, my + (lPts[i].y - my) * scale);
        }
        for (let i = rPts.length - 1; i >= 0; i--) {
            const mx = (lPts[i].x + rPts[i].x) / 2;
            const my = (lPts[i].y + rPts[i].y) / 2;
            g.lineTo(mx + (rPts[i].x - mx) * scale, my + (rPts[i].y - my) * scale);
        }
        g.closePath();
        g.fillPath();
    }

    private cubic(
        p0: { x: number; y: number },
        p1: { x: number; y: number },
        p2: { x: number; y: number },
        p3: { x: number; y: number },
        t: number
    ): { x: number; y: number } {
        const inv = 1 - t;
        const it2 = inv * inv;
        const t2 = t * t;
        return {
            x: inv * it2 * p0.x + 3 * it2 * t * p1.x + 3 * inv * t2 * p2.x + t2 * t * p3.x,
            y: inv * it2 * p0.y + 3 * it2 * t * p1.y + 3 * inv * t2 * p2.y + t2 * t * p3.y
        };
    }

    /** Ruido determinístico por bucket para parpadeo eléctrico. */
    private noise(seed: number, index: number, bucket: number): number {
        const n = Math.sin(seed * 12.9898 + index * 78.233 + bucket * 37.719) * 43758.5453;
        return (n - Math.floor(n)) * 2 - 1; // -1..1
    }

    private restoreMaxVelocity(): void {
        if (!this.maxVelocityRaised) return;
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body | undefined;
        if (body) {
            const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
        }
        this.maxVelocityRaised = false;
        this.raiSpeed = 0;
    }

    private clearBolts(): void {
        this.bolts.length = 0;
        this.trailAccumulator = 0;
        this.lightning.clear();
    }

    public clearEffects(): void {
        this.clearBolts();
    }

    public destroy(): void {
        this.clearBolts();
        this.lightning.destroy();
    }
}
