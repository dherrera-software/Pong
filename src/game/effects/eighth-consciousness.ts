import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH, PADDLE_HEIGHT, PADDLE_WIDTH } from '../config/gameplay';
import { SpinServeEffect } from './spin-serve';

interface GhostTrailDot
{
    image: Phaser.GameObjects.Image;
}

interface GhostBall
{
    image: Phaser.GameObjects.Image;
    trail: GhostTrailDot[];
    spin: SpinServeEffect;
    vx: number;
    vy: number;
    baseSpeed: number;
    startX: number;
    fadeEndX: number;
    forwardDir: 1 | -1;
    ageMs: number;
    curveAmp: number;
    curveFreq: number;
    curvePhase: number;
    lifeMs: number;
    active: boolean;
}

const MAX_ALPHA = 1;
const TRAIL_COUNT = 5;
const TOTAL_BALLS = 5;

function mulberry32 (seed: number): () => number
{
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Bolas fantasma de "Eighth Consciousness" (paleta gris).
 *
 * - Genera 5 trayectorias amplias y dinámicas (1 bola real elegida al azar + 4 fantasmas).
 * - Los fantasmas se curvan/ondulan en su recorrido y se desvanecen por completo
 *   al cruzar los 3/4 de la cancha hacia el lado oponente.
 */
export class EighthConsciousnessEffect
{
    private readonly ghosts: GhostBall[] = [];

    constructor (scene: Phaser.Scene)
    {
        for (let i = 0; i < ABILITIES.GRAY.DUPLICATE_MAX; i++)
        {
            const image = scene.add.image(0, 0, 'neon-ball');
            image.setDepth(5.5);
            image.setVisible(false);

            const trail: GhostTrailDot[] = [];
            for (let t = 0; t < TRAIL_COUNT; t++)
            {
                const frac = (t + 1) / (TRAIL_COUNT + 1);
                const dot = scene.add.image(0, 0, 'neon-ball');
                dot.setDepth(5);
                dot.setAlpha(0.32 * (1 - frac));
                dot.setScale(1 - frac * 0.35);
                dot.setVisible(false);
                trail.push({ image: dot });
            }

            this.ghosts.push({
                image,
                trail,
                spin: new SpinServeEffect(scene),
                vx: 0,
                vy: 0,
                baseSpeed: 0,
                startX: 0,
                fadeEndX: GAME_WIDTH * 0.75,
                forwardDir: 1,
                ageMs: 0,
                curveAmp: 0,
                curveFreq: 0,
                curvePhase: 0,
                lifeMs: 0,
                active: false
            });
        }
    }

    /**
     * Invoca 4 fantasmas + la bola real (5 en total) en 5 direcciones amplias y dinámicas;
     * cualquiera de las 5 posiciones puede ser aleatoriamente la bola real.
     */
    public spawn (
        source: Phaser.GameObjects.Image,
        body: Phaser.Physics.Arcade.Body,
        seed?: number
    ): void
    {
        const rand = seed !== undefined ? mulberry32(seed) : Math.random;
        const x = source.x;
        const y = source.y;
        const baseAngle = Math.atan2(body.velocity.y, body.velocity.x);
        const baseSpeed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const forwardDir: 1 | -1 = body.velocity.x >= 0 ? 1 : -1;
        const fadeEndX = forwardDir === 1 ? GAME_WIDTH * 0.75 : GAME_WIDTH * 0.25;

        // 5 direcciones bien diferenciadas hacia el lado rival; elegimos una al azar para la real.
        const slots = [-0.56, -0.28, 0, 0.28, 0.56].map(
            (offset) => offset + (rand() - 0.5) * 0.08
        );
        const realIndex = Math.floor(rand() * TOTAL_BALLS);

        // Limitar el ángulo de la bola real para evitar trayectorias demasiado verticales.
        const rawMainAngle = baseAngle + slots[realIndex];
        const minHoriz = Math.max(160, baseSpeed * 0.55);
        let mainVx = Math.cos(rawMainAngle) * baseSpeed;
        let mainVy = Math.sin(rawMainAngle) * baseSpeed;
        if (Math.sign(mainVx) !== forwardDir || Math.abs(mainVx) < minHoriz)
        {
            mainVx = forwardDir * minHoriz;
            const signY = mainVy >= 0 ? 1 : -1;
            mainVy = signY * Math.sqrt(Math.max(0, baseSpeed * baseSpeed - mainVx * mainVx));
        }
        body.setVelocity(mainVx, mainVy);

        const ghostOffsets = slots.filter((_, idx) => idx !== realIndex);
        const count = Math.min(ghostOffsets.length, ABILITIES.GRAY.DUPLICATE_SPAWN_PER_HIT);

        for (let i = 0; i < count; i++)
        {
            const ghost = this.pickSlot();
            const rawAngle = baseAngle + ghostOffsets[i];
            const speed = baseSpeed * (0.86 + rand() * 0.28);

            let vx = Math.cos(rawAngle) * speed;
            let vy = Math.sin(rawAngle) * speed;
            if (Math.sign(vx) !== forwardDir || Math.abs(vx) < speed * 0.45)
            {
                vx = forwardDir * speed * 0.55;
                const signY = vy >= 0 ? 1 : -1;
                vy = signY * Math.sqrt(Math.max(0, speed * speed - vx * vx));
            }

            const lateral = (i - (count - 1) / 2) * 5;
            const px = this.clampX(x + Math.cos(rawAngle + Math.PI / 2) * lateral);
            const py = this.clampY(y + Math.sin(rawAngle + Math.PI / 2) * lateral);

            ghost.vx = vx;
            ghost.vy = vy;
            ghost.baseSpeed = speed;
            ghost.startX = px;
            ghost.fadeEndX = fadeEndX;
            ghost.forwardDir = forwardDir;
            ghost.ageMs = 0;
            // Curvatura/ondulación dinámica distinta para cada pelota fantasma.
            ghost.curveAmp = (i % 2 === 0 ? 1 : -1) * (160 + rand() * 140);
            ghost.curveFreq = 0.0055 + rand() * 0.004;
            ghost.curvePhase = rand() * Math.PI * 2;
            ghost.lifeMs = Math.max(2200, ABILITIES.GRAY.DUPLICATE_LIFETIME_MS);
            ghost.active = true;

            this.applySourceVisual(ghost, source);
            ghost.image.setPosition(px, py);
            ghost.image.setVisible(true);
            ghost.spin.setAlpha(MAX_ALPHA);
            ghost.spin.begin(px, py);

            for (let t = 0; t < ghost.trail.length; t++)
            {
                const dot = ghost.trail[t].image;
                const frac = (t + 1) / (ghost.trail.length + 1);
                dot.setPosition(px, py);
                dot.setScale(source.scaleX * (1 - frac * 0.35), source.scaleY * (1 - frac * 0.35));
                dot.setAlpha(0.32 * (1 - frac));
                dot.setTint(source.tintTopLeft);
                dot.setBlendMode(source.blendMode as number);
                dot.setVisible(true);
            }
        }
    }

    public update (
        deltaMs: number,
        leftPaddle?: { x: number; y: number },
        rightPaddle?: { x: number; y: number },
        onCloneHit?: (x: number, y: number, radius: number) => boolean
    ): void
    {
        const step = Math.min(Math.max(deltaMs, 0), 50);
        const dt = step / 1000;

        for (const ghost of this.ghosts)
        {
            if (!ghost.active) continue;

            ghost.lifeMs -= step;
            ghost.ageMs += step;
            if (ghost.lifeMs <= 0)
            {
                this.deactivate(ghost);
                continue;
            }

            this.advanceTrail(ghost);

            // Desplazamiento dinámico curvo/ondulado en lugar de línea recta.
            const sway = Math.sin(ghost.ageMs * ghost.curveFreq + ghost.curvePhase) * ghost.curveAmp;
            let x = ghost.image.x + ghost.vx * dt;
            let y = ghost.image.y + (ghost.vy + sway) * dt;

            // Rebote en paredes superior/inferior.
            if (y - BALL_RADIUS <= 0 && ghost.vy + sway < 0)
            {
                y = BALL_RADIUS;
                ghost.vy = -ghost.vy;
                ghost.curveAmp = -ghost.curveAmp;
            }
            else if (y + BALL_RADIUS >= GAME_HEIGHT && ghost.vy + sway > 0)
            {
                y = GAME_HEIGHT - BALL_RADIUS;
                ghost.vy = -ghost.vy;
                ghost.curveAmp = -ghost.curveAmp;
            }

            // Desvanecimiento exacto al cruzar los 3/4 de la cancha hacia el rival.
            const totalSpan = Math.max(1, Math.abs(ghost.fadeEndX - ghost.startX));
            const traveled = (x - ghost.startX) * ghost.forwardDir;
            const progress = Math.max(0, traveled / totalSpan);

            if (progress >= 1 || x < -BALL_RADIUS * 4 || x > GAME_WIDTH + BALL_RADIUS * 4)
            {
                this.deactivate(ghost);
                continue;
            }

            if (onCloneHit && onCloneHit(x, y, BALL_RADIUS))
            {
                this.deactivate(ghost);
                continue;
            }

            if (leftPaddle && rightPaddle && this.hitsPaddle(x, y, ghost.vx, leftPaddle, rightPaddle))
            {
                this.clear();
                return;
            }

            ghost.image.setPosition(x, y);

            const alpha = MAX_ALPHA * Math.max(0, 1 - Math.pow(progress, 1.15));
            ghost.image.setAlpha(alpha);
            this.fadeTrail(ghost, alpha);
            ghost.spin.setAlpha(alpha);
            ghost.spin.update(x, y, step, true);
        }
    }

    public hasActive (): boolean
    {
        return this.ghosts.some((g) => g.active);
    }

    public clear (): void
    {
        for (const ghost of this.ghosts)
        {
            this.deactivate(ghost);
        }
    }

    public destroy (): void
    {
        for (const ghost of this.ghosts)
        {
            ghost.image.destroy();
            for (const dot of ghost.trail)
            {
                dot.image.destroy();
            }
            ghost.spin.destroy();
        }
        this.ghosts.length = 0;
    }

    private hitsPaddle (
        x: number,
        y: number,
        vx: number,
        leftPaddle: { x: number; y: number },
        rightPaddle: { x: number; y: number }
    ): boolean
    {
        const paddle = vx > 0 ? rightPaddle : (vx < 0 ? leftPaddle : null);
        if (!paddle) return false;

        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;
        const closestX = Math.max(paddle.x - halfW, Math.min(x, paddle.x + halfW));
        const closestY = Math.max(paddle.y - halfH, Math.min(y, paddle.y + halfH));
        const dx = x - closestX;
        const dy = y - closestY;
        return (dx * dx) + (dy * dy) <= BALL_RADIUS * BALL_RADIUS;
    }

    private advanceTrail (ghost: GhostBall): void
    {
        for (let i = ghost.trail.length - 1; i > 0; i--)
        {
            const prev = ghost.trail[i - 1].image;
            ghost.trail[i].image.setPosition(prev.x, prev.y);
        }
        if (ghost.trail.length > 0)
        {
            ghost.trail[0].image.setPosition(ghost.image.x, ghost.image.y);
        }
    }

    private applySourceVisual (ghost: GhostBall, source: Phaser.GameObjects.Image): void
    {
        ghost.image.setScale(source.scaleX, source.scaleY);
        ghost.image.setTint(source.tintTopLeft);
        ghost.image.setAlpha(MAX_ALPHA);
        ghost.image.setBlendMode(source.blendMode as number);
    }

    private fadeTrail (ghost: GhostBall, headAlpha: number): void
    {
        for (let i = 0; i < ghost.trail.length; i++)
        {
            const frac = (i + 1) / (ghost.trail.length + 1);
            ghost.trail[i].image.setAlpha(headAlpha * 0.32 * (1 - frac));
        }
    }

    private pickSlot (): GhostBall
    {
        const free = this.ghosts.find((ghost) => !ghost.active);
        if (free)
        {
            return free;
        }

        let oldest = this.ghosts[0];
        for (const ghost of this.ghosts)
        {
            if (ghost.lifeMs < oldest.lifeMs)
            {
                oldest = ghost;
            }
        }
        return oldest;
    }

    private deactivate (ghost: GhostBall): void
    {
        ghost.active = false;
        ghost.lifeMs = 0;
        ghost.image.setVisible(false);
        for (const dot of ghost.trail)
        {
            dot.image.setVisible(false);
        }
        ghost.spin.end();
    }

    private clampX (x: number): number
    {
        return Math.max(BALL_RADIUS, Math.min(GAME_WIDTH - BALL_RADIUS, x));
    }

    private clampY (y: number): number
    {
        return Math.max(BALL_RADIUS, Math.min(GAME_HEIGHT - BALL_RADIUS, y));
    }
}
