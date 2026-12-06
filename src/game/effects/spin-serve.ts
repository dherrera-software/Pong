import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';

interface TrailPoint
{
    x: number;
    y: number;
}

/**
 * Efecto visual del Spin Serve: estela curva amarilla y marcador giratorio
 * sobre la bola. La curvatura real la aplica BallPhysics; este efecto solo
 * comunica visualmente que la bola está girando.
 */
export class SpinServeEffect
{
    private readonly graphics: Phaser.GameObjects.Graphics;
    private readonly trail: TrailPoint[] = [];
    private active = false;
    private markerAngle = 0;
    private color = ABILITIES.YELLOW.SPIN_COLOR;

    private static readonly MAX_TRAIL_POINTS = 16;

    constructor (scene: Phaser.Scene)
    {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(7);
    }

    public begin (x: number, y: number, color: number = ABILITIES.YELLOW.SPIN_COLOR): void
    {
        this.active = true;
        this.markerAngle = 0;
        this.color = color;
        this.trail.length = 0;
        this.trail.push({ x, y });
        this.graphics.clear();
    }

    public update (
        x: number,
        y: number,
        delta: number,
        active: boolean
    ): void
    {
        if (!active)
        {
            if (this.active)
            {
                this.end();
            }
            return;
        }

        if (!this.active)
        {
            this.begin(x, y);
        }

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        this.markerAngle += 9 * dt;

        this.pushTrailPoint(x, y);
        this.draw(x, y);
    }

    private pushTrailPoint (x: number, y: number): void
    {
        const last = this.trail[this.trail.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 2)
        {
            return;
        }

        this.trail.push({ x, y });

        if (this.trail.length > SpinServeEffect.MAX_TRAIL_POINTS)
        {
            this.trail.shift();
        }
    }

    private draw (x: number, y: number): void
    {
        const g = this.graphics;
        const color = this.color;

        g.clear();

        // Halo amarillo alrededor de la bola.
        g.fillStyle(color, 0.14);
        g.fillCircle(x, y, BALL_RADIUS + 7);

        // Estela curva: segmentos con opacidad creciente hacia la bola.
        const total = this.trail.length;
        for (let i = 1; i < total; i++)
        {
            const from = this.trail[i - 1];
            const to = this.trail[i];
            const progress = i / total;

            g.lineStyle(4, color, 0.06 + progress * 0.22);
            g.lineBetween(from.x, from.y, to.x, to.y);
        }

        // Tres puntos girando dentro de la bola (la textura base es lisa,
        // así que este marcador es el que hace visible la rotación).
        g.fillStyle(color, 0.95);
        for (let i = 0; i < 3; i++)
        {
            const angle = this.markerAngle + (i * Math.PI * 2) / 3;
            const px = x + Math.cos(angle) * 4.5;
            const py = y + Math.sin(angle) * 4.5;
            g.fillCircle(px, py, 1.9);
        }
    }

    public setAlpha (alpha: number): void
    {
        this.graphics.setAlpha(alpha);
    }

    public end (): void
    {
        this.active = false;
        this.trail.length = 0;
        this.graphics.clear();
    }

    public clear (): void
    {
        this.end();
    }

    public destroy (): void
    {
        this.end();
        this.graphics.destroy();
    }
}
