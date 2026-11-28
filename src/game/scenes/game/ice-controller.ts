import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { playSfx } from '../../audio/sound';
import { isIceOwnerHit } from './ice-ownership';

/** Actualización de World of Ice, Tannhäuser Serve y cristales. */
export class IceController
{
    constructor (private readonly scene: GameScene)
    {
    }

    public updateEffects (delta: number): void
    {
        const s = this.scene;

        if (!s.isCountdown && s.iceAbilities.isEnabled())
        {
            s.iceAbilities.tick(
                delta,
                s.ball.x,
                s.ball.y,
                s.leftPaddle.x,
                s.leftPaddle.y,
                s.rightPaddle.x,
                s.rightPaddle.y
            );
            s.worldOfIce.renderCrystals(s.iceAbilities.getCrystals(), delta);
            s.tannhauserServe.update(delta);
            s.tannhauserServe.renderRail(s.ball.x, s.ball.y);

            // Congelar únicamente al jugador fijado al romper los cristales.
            // El objetivo no cambia aunque la bola toque después otra paleta.
            if (s.iceAbilities.isFrozen())
            {
                const frozenPlayer = s.iceAbilities.getFrozenPlayer();
                const targetPaddle = frozenPlayer === 1 ? s.leftPaddle : s.rightPaddle;
                const targetBody = targetPaddle.body as Phaser.Physics.Arcade.Body;
                targetBody.setVelocityY(0);
                s.worldOfIce.renderFreezeBlock(targetPaddle.x, targetPaddle.y, delta);
            }
            else
            {
                // Limpiar inmediatamente el bloque de hielo si ya no está congelado
                s.worldOfIce.clearFreezeBlock();
            }

            // Detectar golpe de bola contra cristales de hielo
            const hitIndex = s.iceAbilities.findCrystalHit(s.ball.x, s.ball.y);
            if (hitIndex >= 0)
            {
                const crystalHitter = s.iceAbilities.getLastBallHitter();
                const ownerHit = isIceOwnerHit(s, crystalHitter);

                if (ownerHit && crystalHitter !== null)
                {
                    // El usuario de la habilidad golpeó: se rompen TODOS los cristales y se regeneran tras el delay
                    const brokenCrystals = s.iceAbilities.shatterAllAndScheduleRespawn();
                    for (const bc of brokenCrystals)
                    {
                        s.worldOfIce.playShatter(bc.x, bc.y);
                    }

                    playSfx(s, 'ice_crush');

                    // Congela al rival del dueño que golpeó (únicamente su movimiento,
                    // sin desactivar sus habilidades). El objetivo queda fijo.
                    // Sin mensajes en el HUD: el bloque de hielo comunica el efecto.
                    s.iceAbilities.freezeOpponent(crystalHitter, ABILITIES.ICE.FREEZE_DURATION_MS);
                }
                else
                {
                    // La paleta enemiga dio el golpe (o saque inicial): se rompe solo el cristal que toca la trayectoria y NO se regenera
                    const broken = s.iceAbilities.shatterSingleWithoutRespawn(hitIndex);
                    if (broken)
                    {
                        s.worldOfIce.playShatter(broken.x, broken.y);
                    }

                    playSfx(s, 'ice_crush');
                }
            }
        }
        else
        {
            s.worldOfIce.clearFreezeBlock();
        }

        // La ruptura debe seguir animándose aunque World of Ice ya esté apagado.
        s.worldOfIce.updateShatter(delta);
    }
}
