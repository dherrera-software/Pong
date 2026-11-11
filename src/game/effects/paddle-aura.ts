import { BlendModes } from 'phaser';
import { PADDLE_HEIGHT, PADDLE_WIDTH } from '../config/gameplay';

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

/**
 * Aura de Ki / Llamas amarillas anime estilo "Super Saiyan", idéntica a la referencia.
 * Envuelve la paleta blanca con llamas de energía ascendentes, resplandor dorado
 * y chispas de energía que suben continuamente.
 */
export class PaddleKiAura
{
    private container: Phaser.GameObjects.Container;
    private glowGraphics: Phaser.GameObjects.Graphics;
    private flameGraphics: Phaser.GameObjects.Graphics;
    private sparksGraphics: Phaser.GameObjects.Graphics;
    private sparks: Spark[] = [];
    private flameTime: number = 0;
    private visible: boolean = false;

    constructor (scene: Phaser.Scene)
    {
        this.glowGraphics = scene.add.graphics();
        this.flameGraphics = scene.add.graphics();
        this.sparksGraphics = scene.add.graphics();

        // Usar ADD blend mode para lograr ese brillo incandescente ardiente de anime
        this.glowGraphics.setBlendMode(BlendModes.ADD);
        this.flameGraphics.setBlendMode(BlendModes.ADD);
        this.sparksGraphics.setBlendMode(BlendModes.ADD);

        this.container = scene.add.container(0, 0, [
            this.glowGraphics,
            this.flameGraphics,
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
        paddle: Phaser.Physics.Arcade.Image,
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
                this.flameGraphics.clear();
                this.sparksGraphics.clear();
            }
            return;
        }

        this.visible = true;
        this.container.setVisible(true);

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        this.flameTime += dt * (highIntensity ? 8.5 : 5.0);

        const cx = paddle.x;
        const cy = paddle.y;
        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;

        const intensity = highIntensity ? 1.0 : 0.65;

        // 1. DIBUJAR RESPLANDOR DORADO PROFUNDO (Bloom alrededor de toda la paleta)
        this.drawBloom(cx, cy, halfW, halfH, intensity);

        // 2. DIBUJAR LLAMAS DE KI ONDEANTES Y ASCENDENTES
        this.drawFlames(cx, cy, halfW, halfH, intensity);

        // 3. ACTUALIZAR Y DIBUJAR CHISPAS / EMBERS DORADOS QUE SUBEN
        this.drawSparks(cx, cy, dt, intensity);
    }

    private drawBloom (cx: number, cy: number, halfW: number, halfH: number, intensity: number): void
    {
        const g = this.glowGraphics;
        g.clear();

        // 3 capas de resplandor suave concéntrico alrededor de la silueta rectangular
        const layers = [
            { padX: 18, padY: 22, color: 0xffaa00, alpha: 0.18 * intensity },
            { padX: 12, padY: 15, color: 0xffcc00, alpha: 0.28 * intensity },
            { padX: 6, padY: 8, color: 0xffff33, alpha: 0.45 * intensity }
        ];

        for (const layer of layers)
        {
            g.fillStyle(layer.color, layer.alpha);
            g.fillRoundedRect(
                cx - halfW - layer.padX,
                cy - halfH - layer.padY,
                (halfW * 2) + (layer.padX * 2),
                (halfH * 2) + (layer.padY * 2),
                layer.padX + 4
            );
        }
    }

    private drawFlames (cx: number, cy: number, halfW: number, halfH: number, intensity: number): void
    {
        const g = this.flameGraphics;
        g.clear();

        const time = this.flameTime;

        // Dibuja lengüetas de fuego laterales (izq y der) y superior/inferior
        this.drawEdgeFlames(g, cx - halfW, cy - halfH, cy + halfH, -1, time, intensity);
        this.drawEdgeFlames(g, cx + halfW, cy - halfH, cy + halfH, 1, time + 2.1, intensity);

        // Llamas superiores que brotan hacia arriba (cresta de fuego)
        this.drawTopFlames(g, cx, cy - halfH, halfW, time, intensity);

        // Llamas inferiores envolventes
        this.drawBottomFlames(g, cx, cy + halfH, halfW, time, intensity);
    }

    private drawEdgeFlames (
        g: Phaser.GameObjects.Graphics,
        edgeX: number,
        topY: number,
        bottomY: number,
        dirX: number,
        time: number,
        intensity: number
    ): void
    {
        const tongueCount = 14;
        const stepY = (bottomY - topY) / (tongueCount - 1);

        for (let i = 0; i < tongueCount; i++)
        {
            const baseY = topY + (i * stepY);
            // Ondulación senoidal ascendente estilo anime
            const wave = Math.sin((time * 2.6) - (i * 0.75));
            const wave2 = Math.cos((time * 4.1) + (i * 1.1));

            const maxReach = (14 + (wave * 9) + (wave2 * 5)) * intensity;
            const tipX = edgeX + (dirX * maxReach);
            const tipY = baseY - (8 + (wave * 7));

            // Fuego dorado exterior
            g.fillStyle(0xffa800, 0.45 * intensity);
            g.fillTriangle(
                edgeX, baseY - 6,
                edgeX, baseY + 6,
                tipX, tipY
            );

            // Fuego amarillo brillante central
            g.fillStyle(0xffea00, 0.75 * intensity);
            g.fillTriangle(
                edgeX, baseY - 3.5,
                edgeX, baseY + 3.5,
                edgeX + (dirX * maxReach * 0.72), tipY + 1.5
            );

            // Núcleo blanco caliente en la raíz de la llama
            g.fillStyle(0xffffff, 0.85 * intensity);
            g.fillTriangle(
                edgeX, baseY - 1.5,
                edgeX, baseY + 1.5,
                edgeX + (dirX * maxReach * 0.35), baseY - 2
            );
        }
    }

    private drawTopFlames (
        g: Phaser.GameObjects.Graphics,
        cx: number,
        topY: number,
        halfW: number,
        time: number,
        intensity: number
    ): void
    {
        // En la parte superior las llamas ascienden con más fuerza
        for (let i = -2; i <= 2; i++)
        {
            const bx = cx + (i * (halfW / 2));
            const wave = Math.sin((time * 3.2) + (i * 1.4));
            const flameHeight = (18 + (wave * 10)) * intensity;

            g.fillStyle(0xff9900, 0.4 * intensity);
            g.fillTriangle(bx - 5, topY, bx + 5, topY, bx + (wave * 4), topY - flameHeight);

            g.fillStyle(0xffea00, 0.7 * intensity);
            g.fillTriangle(bx - 3, topY, bx + 3, topY, bx + (wave * 3), topY - (flameHeight * 0.7));

            g.fillStyle(0xffffff, 0.9 * intensity);
            g.fillTriangle(bx - 1.5, topY, bx + 1.5, topY, bx, topY - (flameHeight * 0.35));
        }
    }

    private drawBottomFlames (
        g: Phaser.GameObjects.Graphics,
        cx: number,
        bottomY: number,
        halfW: number,
        time: number,
        intensity: number
    ): void
    {
        const wave = Math.sin(time * 2.8);
        const flameHeight = (10 + (wave * 5)) * intensity;

        g.fillStyle(0xffa200, 0.35 * intensity);
        g.fillTriangle(cx - halfW, bottomY, cx + halfW, bottomY, cx + (wave * 3), bottomY + flameHeight);

        g.fillStyle(0xffea00, 0.65 * intensity);
        g.fillTriangle(cx - (halfW * 0.7), bottomY, cx + (halfW * 0.7), bottomY, cx, bottomY + (flameHeight * 0.6));
    }

    private drawSparks (cx: number, cy: number, dt: number, intensity: number): void
    {
        const g = this.sparksGraphics;
        g.clear();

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

            // Dibujar chispa brillante amarilla/dorada
            g.fillStyle(0xfff566, currentAlpha);
            g.fillCircle(s.x, s.y, s.size);
            g.fillStyle(0xffffff, currentAlpha * 0.9);
            g.fillCircle(s.x, s.y, s.size * 0.5);
        }
    }

    public clear (): void
    {
        this.glowGraphics.clear();
        this.flameGraphics.clear();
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
