import type { GameScene } from './scene-api';
import { EighthConsciousnessEffect } from '../../effects/eighth-consciousness';

/**
 * Controlador de "Eighth Consciousness" (paleta gris):
 * - Cada golpe del jugador gris invoca bolas fantasma (máximo 5).
 * - El +20% de velocidad de la paleta es pasivo y se aplica en InputController.
 */
export class GrayController
{
    private readonly effect: EighthConsciousnessEffect;

    constructor (private readonly scene: GameScene)
    {
        this.effect = new EighthConsciousnessEffect(scene);
    }

    /**
     * Invoca los duplicados y desvía la bola principal para que se diferencien.
     * Los fantasmas heredan el aspecto visual de la bola real.
     */
    public spawnDuplicates (body: Phaser.Physics.Arcade.Body): void
    {
        if (!this.scene.grayAbilities.isEnabled())
        {
            return;
        }

        this.effect.spawn(this.scene.ball, body);
    }

    public update (delta: number): void
    {
        if (!this.scene.grayAbilities.isEnabled())
        {
            this.effect.clear();
            return;
        }

        this.effect.update(delta, this.scene.leftPaddle, this.scene.rightPaddle);
    }

    public resetRound (): void
    {
        this.effect.clear();
    }

    public clearEffects (): void
    {
        this.effect.clear();
    }

    public destroy (): void
    {
        this.effect.destroy();
    }
}
