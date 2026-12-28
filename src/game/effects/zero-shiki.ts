import { BlendModes } from '../utils/phaser-lite';
import type { GameScene } from '../scenes/game/scene-api';
import { BALL_RADIUS, GAME_HEIGHT } from '../config/gameplay';
import { PinkTrajectory } from '../scenes/game/pink-trajectory';

const ZERO_SHIKI_STOP_MS = 500;
const ZERO_SHIKI_HOLD_MS = 350;
const ZERO_SHIKI_HALF_WIDTH = 20;
const ZERO_SHIKI_COLOR = 0x34d399;
const ZERO_SHIKI_CORE = 0xeafff5;
const DUST_COLOR = 0xd6cfc2;

interface DustPuff {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    lifeMs: number;
    maxLifeMs: number;
}

/**
 * Zero Shiki Drop / Zero Shiki Serve (paleta verde esmeralda):
 * - Mayor prioridad sobre el resto de habilidades.
 * - Se arma al golpear la paleta verde esmeralda (incluyendo el saque).
 * - Al tocar la pared superior o inferior en la zona central
 *   x = 400 ± 20 px (40 px de ancho total): NO rebota, se pega a la pared,
 *   rueda en REVERSA levantando polvo y derrape, y frena hasta 0 en 0.5 s.
 * - Al detenerse por completo, concede el punto automáticamente al dueño.
 */
export class ZeroShikiController
{
    private readonly dustGraphics: Phaser.GameObjects.Graphics;
    private readonly glowGraphics: Phaser.GameObjects.Graphics;
    private armed = false;
    private active = false;
    private isServe = false;
    private owner: 1 | 2 | null = null;
    private reverseVx = 0;
    private wallX = 0;
    private wallY = 0;
    private wallDir: 1 | -1 = 1;
    private elapsedMs = 0;
    private dustAccumulator = 0;
    private dust: DustPuff[] = [];

    constructor (private readonly scene: GameScene)
    {
        this.dustGraphics = scene.add.graphics();
        this.dustGraphics.setDepth(5.5);

        this.glowGraphics = scene.add.graphics();
        this.glowGraphics.setDepth(5.6);
        this.glowGraphics.setBlendMode(BlendModes.ADD);
    }

    public arm (owner: 1 | 2, isServe: boolean): void
    {
        this.armed = true;
        this.active = false;
        this.isServe = isServe;
        this.owner = owner;
        this.elapsedMs = 0;
    }

    public disarm (): void
    {
        if (this.active) return;
        this.armed = false;
        this.isServe = false;
        this.owner = null;
    }

    public isArmed (): boolean
    {
        return this.armed;
    }

    public isActive (): boolean
    {
        return this.active;
    }

    public isServeActive (): boolean
    {
        return this.active && this.isServe;
    }

    /**
     * Intenta activar Zero Shiki en el impacto con la pared.
     * Devuelve true si tomó control exclusivo de la pelota.
     */
    public tryActivateOnWall (
        ball: Phaser.Physics.Arcade.Image,
        body: Phaser.Physics.Arcade.Body,
        direction: 1 | -1
    ): boolean
    {
        if (!this.armed || this.owner === null)
        {
            return false;
        }

        const inCenterZone = Math.abs(ball.x - PinkTrajectory.ZONE_CENTER_X) <= ZERO_SHIKI_HALF_WIDTH;
        if (!inCenterZone)
        {
            return false;
        }

        this.armed = false;
        this.active = true;
        this.elapsedMs = 0;
        this.dustAccumulator = 0;
        this.wallDir = direction;
        this.wallX = ball.x;
        this.wallY = direction === 1 ? BALL_RADIUS : GAME_HEIGHT - BALL_RADIUS;

        // NO rebota: queda pegada a la pared y rueda en REVERSA hacia el lado del lanzador.
        const incomingSign = body.velocity.x >= 0 ? 1 : -1;
        const speedMag = Math.min(260, Math.max(120, Math.abs(body.velocity.x) * 0.45));
        this.reverseVx = -incomingSign * speedMag;

        ball.setY(this.wallY);
        ball.setVisible(true);
        ball.setAlpha(1);
        body.setVelocity(this.reverseVx, 0);
        this.scene.emitOnlineFx({ type: 'zero_shiki_start', x: this.wallX, y: this.wallY, dir: this.wallDir });

        // Nube inicial de polvo en el punto de contacto (estilo anime).
        for (let i = 0; i < 12; i++)
        {
            const maxLifeMs = 320 + Math.random() * 200;
            this.dust.push({
                x: this.wallX + (Math.random() - 0.5) * 20,
                y: this.wallY + direction * (Math.random() * 6),
                vx: (Math.random() - 0.5) * 90 + incomingSign * 20,
                vy: direction * (18 + Math.random() * 48),
                radius: 5 + Math.random() * 6,
                lifeMs: maxLifeMs,
                maxLifeMs
            });
        }

        return true;
    }

    public update (delta: number): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isPaused || s.isCountdown)
        {
            return;
        }

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        for (let i = this.dust.length - 1; i >= 0; i--)
        {
            const p = this.dust[i];
            p.lifeMs -= delta;
            if (p.lifeMs <= 0)
            {
                this.dust.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.25, dt);
            p.vy *= Math.pow(0.25, dt);
        }

        if (!this.active)
        {
            if (this.dust.length > 0) this.draw(0);
            else
            {
                this.dustGraphics.clear();
                this.glowGraphics.clear();
            }
            return;
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        this.elapsedMs += delta;

        // Mantener siempre visible la pelota mientras dura Zero Shiki.
        s.ball.setVisible(true);
        s.ball.setAlpha(1);
        s.ball.setY(this.wallY);

        if (this.elapsedMs >= ZERO_SHIKI_STOP_MS + ZERO_SHIKI_HOLD_MS)
        {
            const scorer = this.owner;
            body.setVelocity(0, 0);
            this.clear();
            if (scorer !== null && !s.isGameOver)
            {
                s.scorePoint(scorer);
            }
            return;
        }

        if (this.elapsedMs >= ZERO_SHIKI_STOP_MS)
        {
            // Pelota ya detenida: se mantiene visible un instante antes de conceder el punto.
            body.setVelocity(0, 0);
            this.draw(0);
            return;
        }

        // Generar polvo continuo mientras derrapa en reversa.
        this.dustAccumulator += delta;
        while (this.dustAccumulator >= 35)
        {
            this.dustAccumulator -= 35;
            const maxLifeMs = 260 + Math.random() * 140;
            this.dust.push({
                x: s.ball.x + (Math.random() - 0.5) * 10,
                y: this.wallY + this.wallDir * (Math.random() * 4),
                vx: -this.reverseVx * 0.18 + (Math.random() - 0.5) * 28,
                vy: this.wallDir * (12 + Math.random() * 28),
                radius: 3.5 + Math.random() * 4.5,
                lifeMs: maxLifeMs,
                maxLifeMs
            });
        }

        const remaining = Math.max(0, 1 - this.elapsedMs / ZERO_SHIKI_STOP_MS);
        const speedScale = Math.pow(remaining, 1.3);
        s.ball.setY(this.wallY);
        body.setVelocity(this.reverseVx * speedScale, 0);
        this.draw(remaining);
    }

    private draw (remaining: number): void
    {
        const dg = this.dustGraphics;
        const gg = this.glowGraphics;
        dg.clear();
        gg.clear();

        // Estela/marca de derrape en la pared desde el impacto hasta la bola.
        if (this.active)
        {
            const bx = this.scene.ball.x;
            dg.lineStyle(4, DUST_COLOR, 0.55);
            dg.beginPath();
            dg.moveTo(this.wallX, this.wallY);
            dg.lineTo(bx, this.wallY);
            dg.strokePath();
        }

        // Nubes de polvo levantadas al golpear y al retroceder.
        for (const p of this.dust)
        {
            const t = Math.max(0, p.lifeMs / p.maxLifeMs);
            dg.fillStyle(DUST_COLOR, t * 0.72);
            dg.fillCircle(p.x, p.y, p.radius * (0.7 + 0.5 * (1 - t)));
        }

        // Aura esmeralda discreta mientras frena en reversa.
        if (this.active)
        {
            const bx = this.scene.ball.x;
            const by = this.scene.ball.y;
            const pulse = 1 + Math.sin(this.elapsedMs * 0.04) * 0.12;
            const r = BALL_RADIUS * (1.2 + (1 - remaining) * 0.55) * pulse;

            gg.fillStyle(ZERO_SHIKI_COLOR, 0.25);
            gg.fillCircle(bx, by, r * 1.4);
            gg.lineStyle(2, ZERO_SHIKI_COLOR, 0.72);
            gg.strokeCircle(bx, by, r);
            gg.fillStyle(ZERO_SHIKI_CORE, 0.55);
            gg.fillCircle(bx, by, BALL_RADIUS * 0.75);
        }
    }

    public clear (): void
    {
        if (this.active)
        {
            this.scene.emitOnlineFx({ type: 'zero_shiki_clear' });
        }
        this.armed = false;
        this.active = false;
        this.isServe = false;
        this.owner = null;
        this.elapsedMs = 0;
        this.dustAccumulator = 0;
        this.dust.length = 0;
        this.dustGraphics.clear();
        this.glowGraphics.clear();
    }

    public resetRound (): void
    {
        this.clear();
    }

    public destroy (): void
    {
        this.clear();
        this.dustGraphics.destroy();
        this.glowGraphics.destroy();
    }
}
