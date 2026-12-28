import type { GameScene } from './scene-api';
import { EighthConsciousnessEffect } from '../../effects/eighth-consciousness';
import { EighthConsciousnessBurst } from '../../effects/eighth-consciousness-burst';

/**
 * Controlador de "Eighth Consciousness" (paleta gris):
 * - Cada golpe del jugador gris invoca bolas fantasma (máximo 5) y
 *   un estallido radial anime con óvalos amarillos estirados.
 * - El +20% de velocidad de la paleta es pasivo y se aplica en InputController.
 */
export class GrayController
{
    private readonly effect: EighthConsciousnessEffect;
    private readonly burst: EighthConsciousnessBurst;

    constructor (private readonly scene: GameScene)
    {
        this.effect = new EighthConsciousnessEffect(scene);
        this.burst = new EighthConsciousnessBurst(scene);
    }

    /**
     * Invoca los duplicados, dispara el estallido anime y desvía la bola principal.
     */
    public spawnDuplicates (body: Phaser.Physics.Arcade.Body, seed?: number): void
    {
        if (!this.scene.grayAbilities.isEnabled())
        {
            return;
        }

        this.burst.trigger(this.scene.ball.x, this.scene.ball.y, body.velocity.x, body.velocity.y);
        this.effect.spawn(this.scene.ball, body, seed);
    }

    public update (delta: number): void
    {
        if (!this.scene.grayAbilities.isEnabled())
        {
            this.effect.clear();
            this.burst.clear();
            return;
        }

        this.effect.update(
            delta,
            this.scene.leftPaddle,
            this.scene.rightPaddle,
            (x, y, radius) => this.scene.darkGreen.destroyCloneOnHit(x, y, radius)
        );
        this.burst.update(delta);
    }

    public resetRound (): void
    {
        if (this.effect.hasActive()) this.scene.emitOnlineFx({ type: 'eighth_clear' });
        this.effect.clear();
        this.burst.clear();
    }

    public clearEffects (): void
    {
        if (this.effect.hasActive()) this.scene.emitOnlineFx({ type: 'eighth_clear' });
        // Solo limpia los fantasmas; el estallido de impacto termina de animarse solo.
        this.effect.clear();
    }

    public destroy (): void
    {
        this.effect.destroy();
        this.burst.destroy();
    }
}
