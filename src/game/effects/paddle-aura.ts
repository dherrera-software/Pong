import { BlendModes } from 'phaser';
import { PADDLE_HEIGHT, PADDLE_WIDTH } from '../config/gameplay';
import type { PaddleSkin } from '../types';

interface Spark
{
    x: number;
    y: number;
    vx: number;
    vy: number;
    alpha: number;
    life: number;
    maxLife: number;
    size: number;
}

interface AuraColors
{
    layers: Array<{ padX: number; padY: number; color: number; alphaFactor: number }>;
    sparkOuter: number;
    sparkInner: number;
}

export const SKIN_AURA_COLORS: Record<PaddleSkin, AuraColors> = {
    white: {
        layers: [
            { padX: 18, padY: 22, color: 0x99bbff, alphaFactor: 0.16 },
            { padX: 12, padY: 15, color: 0xddeeff, alphaFactor: 0.28 },
            { padX: 6, padY: 8, color: 0xffffff, alphaFactor: 0.48 }
        ],
        sparkOuter: 0xddeeff,
        sparkInner: 0xffffff
    },
    green: {
        layers: [
            { padX: 18, padY: 22, color: 0x008833, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x00e055, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0x55ff88, alphaFactor: 0.50 }
        ],
        sparkOuter: 0x66ff99,
        sparkInner: 0xeeffea
    },
    cyan: {
        layers: [
            { padX: 18, padY: 22, color: 0x0066cc, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x00bfff, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0x66e5ff, alphaFactor: 0.50 }
        ],
        sparkOuter: 0x33e8ff,
        sparkInner: 0xe6ffff
    }
};

/**
 * Aura de Ki / resplandor anime estilo Tezuka Zone.
 * Envuelve la paleta con un resplandor neón difuso y chispas de energía
 * que suben continuamente en uno de los 3 estilos: blanca, verde o celeste.
 */
export class PaddleKiAura
{
    private container: Phaser.GameObjects.Container;
    private glowGraphics: Phaser.GameObjects.Graphics;
    private sparksGraphics: Phaser.GameObjects.Graphics;
    private sparks: Spark[] = [];
    private visible: boolean = false;
    private skin: PaddleSkin = 'white';

    constructor (scene: Phaser.Scene, skin: PaddleSkin = 'white')
    {
        this.skin = skin;
        this.glowGraphics = scene.add.graphics();
        this.sparksGraphics = scene.add.graphics();

        // Usar ADD blend mode para lograr ese brillo incandescente ardiente de anime
        this.glowGraphics.setBlendMode(BlendModes.ADD);
        this.sparksGraphics.setBlendMode(BlendModes.ADD);

        this.container = scene.add.container(0, 0, [
            this.glowGraphics,
            this.sparksGraphics
        ]);

        // Capa 3: por encima de la cancha (0) y justo detrás de la paleta (4)
        this.container.setDepth(3);
        this.container.setVisible(false);

        // Pre-poblar chispas
        for (let i = 0; i < 20; i++)
        {
            this.sparks.push(this.createSpark(0, 0, true));
        }
    }

    public setSkin (skin: PaddleSkin): void
    {
        this.skin = skin;
    }

    public getSkin (): PaddleSkin
    {
        return this.skin;
    }

    private createSpark (cx: number, cy: number, randomizeY = false): Spark
    {
        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;
        const xOffset = (Math.random() - 0.5) * (halfW * 2 + 24);
        const yStart = randomizeY
            ? cy + (Math.random() - 0.5) * halfH * 2
            : cy + halfH - (Math.random() * 20);

        return {
            x: cx + xOffset,
            y: yStart,
            vx: (Math.random() - 0.5) * 18,
            vy: -40 - (Math.random() * 55),
            alpha: 0.6 + (Math.random() * 0.4),
            life: randomizeY ? Math.random() * 0.8 : 0,
            maxLife: 0.7 + (Math.random() * 0.6),
            size: 1.2 + (Math.random() * 2.2)
        };
    }

    public update (
        paddle: { x: number; y: number },
        active: boolean,
        highIntensity: boolean,
        delta: number
    ): void
    {
        if (!active)
        {
            if (this.visible)
            {
                this.visible = false;
                this.container.setVisible(false);
                this.glowGraphics.clear();
                this.sparksGraphics.clear();
            }
            return;
        }

        this.visible = true;
        this.container.setVisible(true);

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;

        const cx = paddle.x;
        const cy = paddle.y;
        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;

        const intensity = highIntensity ? 1.0 : 0.70;

        // 1. DIBUJAR RESPLANDOR CONCÉNTRICO ALREDEDOR DE LA PALETA
        this.drawBloom(cx, cy, halfW, halfH, intensity);

        // 2. ACTUALIZAR Y DIBUJAR CHISPAS / EMBERS QUE SUBEN
        this.drawSparks(cx, cy, dt, intensity);
    }

    private drawBloom (cx: number, cy: number, halfW: number, halfH: number, intensity: number): void
    {
        const g = this.glowGraphics;
        g.clear();

        const config = SKIN_AURA_COLORS[this.skin] ?? SKIN_AURA_COLORS.white;

        for (const layer of config.layers)
        {
            g.fillStyle(layer.color, layer.alphaFactor * intensity);
            g.fillRoundedRect(
                cx - halfW - layer.padX,
                cy - halfH - layer.padY,
                (halfW * 2) + (layer.padX * 2),
                (halfH * 2) + (layer.padY * 2),
                layer.padX + 4
            );
        }
    }

    private drawSparks (cx: number, cy: number, dt: number, intensity: number): void
    {
        const g = this.sparksGraphics;
        g.clear();

        const config = SKIN_AURA_COLORS[this.skin] ?? SKIN_AURA_COLORS.white;

        for (let i = 0; i < this.sparks.length; i++)
        {
            const s = this.sparks[i];
            s.life += dt;
            s.y += s.vy * dt;
            s.x += s.vx * dt;

            // Al morir se reengendra cerca de la paleta
            if (s.life >= s.maxLife)
            {
                this.sparks[i] = this.createSpark(cx, cy, false);
                continue;
            }

            const progress = s.life / s.maxLife;
            const currentAlpha = Math.sin(progress * Math.PI) * s.alpha * intensity;

            // Dibujar chispa brillante del color del estilo de aura
            g.fillStyle(config.sparkOuter, currentAlpha);
            g.fillCircle(s.x, s.y, s.size);
            g.fillStyle(config.sparkInner, currentAlpha * 0.95);
            g.fillCircle(s.x, s.y, s.size * 0.5);
        }
    }

    public clear (): void
    {
        this.glowGraphics.clear();
        this.sparksGraphics.clear();
        this.visible = false;
        this.container.setVisible(false);
    }

    public destroy (): void
    {
        this.clear();
        this.container.destroy();
    }
}
