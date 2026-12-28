import { BlendModes } from '../utils/phaser-lite';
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
    },
    yellow: {
        layers: [
            { padX: 18, padY: 22, color: 0xcc9900, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0xffd000, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xfff28a, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xffe14d,
        sparkInner: 0xffffcc
    },
    pink: {
        layers: [
            { padX: 18, padY: 22, color: 0xcc1f66, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0xff4da6, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xff9ecb, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xff66b3,
        sparkInner: 0xffe6f2
    },
    purple: {
        layers: [
            { padX: 18, padY: 22, color: 0x5b21b6, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x8b5cf6, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xc4b5fd, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xa78bfa,
        sparkInner: 0xf3e8ff
    },
    orange: {
        layers: [
            { padX: 18, padY: 22, color: 0xc2410c, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0xff7a1a, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xffc08a, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xff9a4a,
        sparkInner: 0xfff1e6
    },
    red: {
        layers: [
            { padX: 18, padY: 22, color: 0x991b1b, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0xff2d2d, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xff9a9a, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xff5c5c,
        sparkInner: 0xffecec
    },
    gray: {
        layers: [
            { padX: 18, padY: 22, color: 0x6b7280, alphaFactor: 0.18 },
            { padX: 12, padY: 15, color: 0x9ca3af, alphaFactor: 0.30 },
            { padX: 6, padY: 8, color: 0xd1d5db, alphaFactor: 0.48 }
        ],
        sparkOuter: 0xbfc7d1,
        sparkInner: 0xf3f4f6
    },
    black: {
        layers: [
            { padX: 18, padY: 22, color: 0x374151, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x6b7280, alphaFactor: 0.30 },
            { padX: 6, padY: 8, color: 0x9ca3af, alphaFactor: 0.46 }
        ],
        sparkOuter: 0x9ca3af,
        sparkInner: 0xe5e7eb
    },
    blue: {
        layers: [
            { padX: 18, padY: 22, color: 0x1d4ed8, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x3b82f6, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0x93c5fd, alphaFactor: 0.50 }
        ],
        sparkOuter: 0x60a5fa,
        sparkInner: 0xdbeafe
    },
    gold: {
        layers: [
            { padX: 18, padY: 22, color: 0xb45309, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0xf59e0b, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xfcd34d, alphaFactor: 0.52 }
        ],
        sparkOuter: 0xfbbf24,
        sparkInner: 0xfef3c7
    },
    brown: {
        layers: [
            { padX: 18, padY: 22, color: 0x6b3a1e, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x92400e, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0xd6a35c, alphaFactor: 0.50 }
        ],
        sparkOuter: 0xc47a3a,
        sparkInner: 0xf5deb3
    },
    dark_green: {
        layers: [
            { padX: 18, padY: 22, color: 0x064e3b, alphaFactor: 0.20 },
            { padX: 12, padY: 15, color: 0x047857, alphaFactor: 0.32 },
            { padX: 6, padY: 8, color: 0x34d399, alphaFactor: 0.50 }
        ],
        sparkOuter: 0x10b981,
        sparkInner: 0xd1fae5
    }
};

const SPARK_COUNT = 14;
const BLOOM_PAD_X = 24;
const BLOOM_PAD_Y = 28;

/**
 * Pre-genera las texturas cacheadas del resplandor de aura para evitar
 * triangular rectángulos redondeados en cada fotograma.
 */
function ensureBloomTexture (scene: Phaser.Scene, skin: PaddleSkin): string
{
    const key = `aura-bloom-${skin}`;
    if (scene.textures.exists(key))
    {
        return key;
    }

    const texW = PADDLE_WIDTH + BLOOM_PAD_X * 2;
    const texH = PADDLE_HEIGHT + BLOOM_PAD_Y * 2;
    const cx = texW / 2;
    const cy = texH / 2;
    const halfW = PADDLE_WIDTH / 2;
    const halfH = PADDLE_HEIGHT / 2;

    const g = scene.make.graphics({}, false);
    const config = SKIN_AURA_COLORS[skin] ?? SKIN_AURA_COLORS.white;

    for (const layer of config.layers)
    {
        g.fillStyle(layer.color, layer.alphaFactor);
        g.fillRoundedRect(
            cx - halfW - layer.padX,
            cy - halfH - layer.padY,
            (halfW * 2) + (layer.padX * 2),
            (halfH * 2) + (layer.padY * 2),
            layer.padX + 4
        );
    }

    g.generateTexture(key, texW, texH);
    g.destroy();
    return key;
}

/**
 * Aura de Ki / resplandor anime estilo Tezuka Zone.
 * Envuelve la paleta con un resplandor neón cacheado en textura y chispas
 * de energía recicladas sin asignaciones por frame.
 */
export class PaddleKiAura
{
    private scene: Phaser.Scene;
    private container: Phaser.GameObjects.Container;
    private glowSprite: Phaser.GameObjects.Image;
    private sparksGraphics: Phaser.GameObjects.Graphics;
    private sparks: Spark[] = [];
    private visible: boolean = false;
    private skin: PaddleSkin = 'white';

    constructor (scene: Phaser.Scene, skin: PaddleSkin = 'white')
    {
        this.scene = scene;
        this.skin = skin;

        const texKey = ensureBloomTexture(scene, skin);
        this.glowSprite = scene.add.image(0, 0, texKey);
        this.glowSprite.setBlendMode(BlendModes.ADD);

        this.sparksGraphics = scene.add.graphics();
        this.sparksGraphics.setBlendMode(BlendModes.ADD);

        this.container = scene.add.container(0, 0, [
            this.glowSprite,
            this.sparksGraphics
        ]);

        // Capa 3: por encima de la cancha (0) y justo detrás de la paleta (4)
        this.container.setDepth(3);
        this.container.setVisible(false);

        // Pre-poblar chispas reutilizables (cero GC durante el gameplay)
        for (let i = 0; i < SPARK_COUNT; i++)
        {
            const spark: Spark = {
                x: 0, y: 0, vx: 0, vy: 0, alpha: 1, life: 0, maxLife: 1, size: 1.5
            };
            this.resetSpark(spark, 0, 0, true);
            this.sparks.push(spark);
        }
    }

    public setSkin (skin: PaddleSkin): void
    {
        if (this.skin === skin) return;
        this.skin = skin;
        const texKey = ensureBloomTexture(this.scene, skin);
        this.glowSprite.setTexture(texKey);
    }

    public getSkin (): PaddleSkin
    {
        return this.skin;
    }

    private resetSpark (s: Spark, cx: number, cy: number, randomizeY = false): void
    {
        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;
        const xOffset = (Math.random() - 0.5) * (halfW * 2 + 24);
        const yStart = randomizeY
            ? cy + (Math.random() - 0.5) * halfH * 2
            : cy + halfH - (Math.random() * 20);

        s.x = cx + xOffset;
        s.y = yStart;
        s.vx = (Math.random() - 0.5) * 18;
        s.vy = -40 - (Math.random() * 55);
        s.alpha = 0.6 + (Math.random() * 0.4);
        s.life = randomizeY ? Math.random() * 0.8 : 0;
        s.maxLife = 0.7 + (Math.random() * 0.6);
        s.size = 1.3 + (Math.random() * 2.0);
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
                this.sparksGraphics.clear();
            }
            return;
        }

        if (!this.visible)
        {
            this.visible = true;
            this.container.setVisible(true);
        }

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        const intensity = highIntensity ? 1.0 : 0.70;

        // 1. Posicionar el sprite pre-renderizado del resplandor (0 triangulación por frame)
        this.glowSprite.setPosition(paddle.x, paddle.y);
        this.glowSprite.setAlpha(intensity);

        // 2. Actualizar y dibujar chispas reutilizadas
        this.drawSparks(paddle.x, paddle.y, dt, intensity);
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

            if (s.life >= s.maxLife)
            {
                this.resetSpark(s, cx, cy, false);
                continue;
            }

            const progress = s.life / s.maxLife;
            const currentAlpha = Math.sin(progress * Math.PI) * s.alpha * intensity;

            g.fillStyle(config.sparkOuter, currentAlpha);
            g.fillCircle(s.x, s.y, s.size);
        }
    }

    /** Desvanece el aura completa (glow + chispas) y la oculta al terminar. */
    public fadeOut (duration: number): void
    {
        this.scene.tweens.killTweensOf(this.container);
        this.scene.tweens.add({
            targets: this.container,
            alpha: 0,
            duration,
            ease: 'Quad.In',
            onComplete: () => this.clear()
        });
    }

    public clear (): void
    {
        this.scene.tweens?.killTweensOf(this.container);
        this.sparksGraphics.clear();
        this.visible = false;
        this.container.setAlpha(1);
        this.container.setVisible(false);
    }

    public destroy (): void
    {
        this.clear();
        this.container.destroy();
    }
}
