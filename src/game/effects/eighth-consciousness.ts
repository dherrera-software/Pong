import { BlendModes } from 'phaser';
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
    lifeMs: number;
    active: boolean;
}

const MAX_ALPHA = 1;
const TRAIL_COUNT = 5;

/**
 * Bolas fantasma de "Eighth Consciousness" (paleta gris).
 *
 * Imágenes puras sin cuerpo físico: rebotan solo en paredes superior/inferior,
 * nunca chocan con paletas ni anotan. Se dibujan igual que la bola real
 * (misma imagen + estela) para que el usuario pueda diferenciarlas por detalle propio.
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
                lifeMs: 0,
                active: false
            });
        }
    }

    /**
     * Invoca fantasmas (4 + bola real = 5) y desvía la bola principal.
     */
    public spawn (
        source: Phaser.GameObjects.Image,
        body: Phaser.Physics.Arcade.Body
    ): void
    {
        const count = ABILITIES.GRAY.DUPLICATE_SPAWN_PER_HIT;
        const x = source.x;
        const y = source.y;
        const baseAngle = Math.atan2(body.velocity.y, body.velocity.x);
        const baseSpeed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));

        const mainOffset = this.pickMainOffset();
        const ghostOffsets = this.pickGhostOffsets(count, mainOffset);

        // Cambiar ángulo de la bola principal en el momento del golpe.
        const mainAngle = baseAngle + mainOffset;
        body.setVelocity(Math.cos(mainAngle) * baseSpeed, Math.sin(mainAngle) * baseSpeed);

        for (let i = 0; i < count; i++)
        {
            const ghost = this.pickSlot();
            const angle = baseAngle + ghostOffsets[i] + (Math.random() - 0.5) * 0.05;
            const speed = baseSpeed * (0.9 + Math.random() * 0.1);

            const lateral = (i - (count - 1) / 2) * 4;
            const px = this.clampX(x + Math.cos(angle + Math.PI / 2) * lateral);
            const py = this.clampY(y + Math.sin(angle + Math.PI / 2) * lateral);

            ghost.vx = Math.cos(angle) * speed;
            ghost.vy = Math.sin(angle) * speed;
            ghost.lifeMs = ABILITIES.GRAY.DUPLICATE_LIFETIME_MS;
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
                dot.setBlendMode(source.blendMode as BlendModes);
                dot.setVisible(true);
            }
        }
    }

    public update (
        deltaMs: number,
        leftPaddle?: { x: number; y: number },
        rightPaddle?: { x: number; y: number }
    ): void
    {
        const step = Math.min(Math.max(deltaMs, 0), 50);
        const dt = step / 1000;
        const fadeMs = ABILITIES.GRAY.DUPLICATE_FADE_MS;

        for (const ghost of this.ghosts)
        {
            if (!ghost.active) continue;

            ghost.lifeMs -= step;
            if (ghost.lifeMs <= 0)
            {
                this.deactivate(ghost);
                continue;
            }

            // Avanzar estela (cascada) antes de mover la cabeza.
            this.advanceTrail(ghost);

            let x = ghost.image.x + ghost.vx * dt;
            let y = ghost.image.y + ghost.vy * dt;

            // Rebote solo en paredes superior/inferior.
            if (y - BALL_RADIUS <= 0 && ghost.vy < 0)
            {
                y = BALL_RADIUS;
                ghost.vy = -ghost.vy;
            }
            else if (y + BALL_RADIUS >= GAME_HEIGHT && ghost.vy > 0)
            {
                y = GAME_HEIGHT - BALL_RADIUS;
                ghost.vy = -ghost.vy;
            }

            if (leftPaddle && rightPaddle && this.hitsPaddle(x, y, ghost.vx, leftPaddle, rightPaddle))
            {
                this.clear();
                return;
            }

            // Fuera de la cancha por los lados: se recicla (nunca anota).
            if (x < -BALL_RADIUS * 4 || x > GAME_WIDTH + BALL_RADIUS * 4)
            {
                this.deactivate(ghost);
                continue;
            }

            ghost.image.setPosition(x, y);

            const fadeProgress = Math.min(1, ghost.lifeMs / fadeMs);
            const alpha = MAX_ALPHA * (0.25 + 0.75 * fadeProgress);
            ghost.image.setAlpha(alpha);
            this.fadeTrail(ghost, alpha);
            ghost.spin.setAlpha(alpha);
            ghost.spin.update(x, y, step, true);
        }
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

    private pickMainOffset (): number
    {
        const spread = ABILITIES.GRAY.DUPLICATE_ANGLE_SPREAD;
        const choices = [-spread, spread, -spread * 0.5, spread * 0.5];
        return choices[Math.floor(Math.random() * choices.length)];
    }

    private pickGhostOffsets (count: number, mainOffset: number): number[]
    {
        const spread = ABILITIES.GRAY.DUPLICATE_ANGLE_SPREAD;
        const candidates = [-spread * 1.8, -spread * 0.9, spread * 0.9, spread * 1.8, 0];
        candidates.sort((a, b) => Math.abs(a - mainOffset) - Math.abs(b - mainOffset));
        const picked = candidates.slice(1, 1 + count);
        while (picked.length < count)
        {
            picked.push((picked.length % 2 === 0 ? -1 : 1) * spread * (0.6 + picked.length * 0.25));
        }
        return picked;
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
        ghost.image.setBlendMode(source.blendMode as BlendModes);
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
