import { BlendModes } from '../utils/phaser-lite';
import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';

interface MoonTrailPoint
{
    x: number;
    y: number;
}

/**
 * Estela del arco de la Moon Volley.
 *
 * La trayectoria real la aplica YellowController girando el vector de velocidad.
 * Este efecto solo dibuja el rastro amarillo ancho que hace visible el arco
 * alto y se desvanece cuando el golpe termina.
 */
export class MoonVolleyEffect
{
    private readonly graphics: Phaser.GameObjects.Graphics;
    private readonly trail: MoonTrailPoint[] = [];
    private active = false;
    private fade = 0;

    private static readonly MAX_TRAIL_POINTS = 44;
    private static readonly FADE_MS = 240;

    constructor (scene: Phaser.Scene)
    {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(6);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    public begin (x: number, y: number): void
    {
        this.active = true;
        this.fade = 1;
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
        if (active)
        {
            if (!this.active)
            {
                this.begin(x, y);
            }

            this.fade = 1;
            this.pushTrailPoint(x, y);
            this.draw();
            return;
        }

        if (!this.active)
        {
            return;
        }

        const dt = Math.min(Math.max(delta, 0), 50);
        this.fade -= dt / MoonVolleyEffect.FADE_MS;

        if (this.fade <= 0)
        {
            this.end();
            return;
        }

        this.draw();
    }

    private pushTrailPoint (x: number, y: number): void
    {
        const last = this.trail[this.trail.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 2)
        {
            return;
        }

        this.trail.push({ x, y });

        if (this.trail.length > MoonVolleyEffect.MAX_TRAIL_POINTS)
        {
            this.trail.shift();
        }
    }

    private draw (): void
    {
        const g = this.graphics;
        const color = ABILITIES.YELLOW.MOON_VOLLEY_TRAIL_COLOR;
        const fade = Math.max(this.fade, 0);
        const total = this.trail.length;

        g.clear();

        for (let i = 1; i < total; i++)
        {
            const from = this.trail[i - 1];
            const to = this.trail[i];
            const progress = i / total;
            const alpha = (0.06 + progress * 0.34) * fade;

            // Halo exterior del arco.
            g.lineStyle(12, color, alpha * 0.34);
            g.lineBetween(from.x, from.y, to.x, to.y);

            // Núcleo brillante.
            g.lineStyle(4, color, alpha);
            g.lineBetween(from.x, from.y, to.x, to.y);
        }

        if (total > 1)
        {
            const head = this.trail[total - 1];
            g.fillStyle(color, 0.18 * fade);
            g.fillCircle(head.x, head.y, BALL_RADIUS + 14);
        }
    }

    public end (): void
    {
        this.active = false;
        this.fade = 0;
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
