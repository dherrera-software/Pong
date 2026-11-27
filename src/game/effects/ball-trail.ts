import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameplay';

const DEFAULT_TRAIL_COUNT = 5;

/**
 * Rastro visual suave para la pelota basado en instancias reutilizadas de `neon-ball`.
 * Evita asignaciones por frame y mantiene la misma estética fluida en menú y en partida.
 */
export class BallTrail
{
    private readonly images: Phaser.GameObjects.Image[] = [];
    private wasActive = false;

    constructor (scene: Phaser.Scene, count: number = DEFAULT_TRAIL_COUNT, depth: number = 5)
    {
        for (let i = 0; i < count; i++)
        {
            const frac = (i + 1) / (count + 1);
            const img = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'neon-ball');
            img.setAlpha(0.32 * (1 - frac));
            img.setScale(1 - frac * 0.35);
            img.setDepth(depth);
            img.setVisible(false);
            this.images.push(img);
        }
    }

    /**
     * Actualiza las posiciones del rastro en cascada o lo oculta si la pelota está inactiva.
     */
    public update (x: number, y: number, active: boolean): void
    {
        if (!active)
        {
            if (this.wasActive)
            {
                this.setVisible(false);
                this.wasActive = false;
            }
            return;
        }

        if (!this.wasActive)
        {
            this.reset(x, y);
            this.setVisible(true);
            this.wasActive = true;
            return;
        }

        for (let i = this.images.length - 1; i > 0; i--)
        {
            this.images[i].setPosition(this.images[i - 1].x, this.images[i - 1].y);
        }
        if (this.images.length > 0)
        {
            this.images[0].setPosition(x, y);
        }
    }

    /**
     * Reposiciona todas las estelas al punto indicado (evita saltos al reiniciar o sacar).
     */
    public reset (x: number, y: number): void
    {
        for (const img of this.images)
        {
            img.setPosition(x, y);
        }
    }

    private setVisible (visible: boolean): void
    {
        for (const img of this.images)
        {
            img.setVisible(visible);
        }
    }

    public destroy (): void
    {
        for (const img of this.images)
        {
            img.destroy();
        }
        this.images.length = 0;
    }
}
