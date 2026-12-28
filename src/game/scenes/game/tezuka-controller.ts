import type { GameScene } from './scene-api';
import { GAME_WIDTH, PADDLE_WIDTH } from '../../config/gameplay';

/** Feedback visual de Tezuka Zone / Phantom sobre paletas y paredes. */
export class TezukaController
{
    constructor (private readonly scene: GameScene)
    {
    }

    public updatePaddleVisuals (delta: number = 16): void
    {
        const s = this.scene;
        if (s.paddleHitFlashP1 > 0)
        {
            s.paddleHitFlashP1 = Math.max(0, s.paddleHitFlashP1 - delta);
        }
        if (s.paddleHitFlashP2 > 0)
        {
            s.paddleHitFlashP2 = Math.max(0, s.paddleHitFlashP2 - delta);
        }

        s.tezukaZone.updatePaddleVisual(s.leftPaddle, 1);
        s.tezukaZone.updatePaddleVisual(s.rightPaddle, 2);

        // Ambas paletas tienen su aura correspondiente según su estilo seleccionado (blanca, verde o celeste)
        s.paddleKiAuraP1.update(s.leftPaddle, true, s.paddleHitFlashP1 > 0, delta);
        s.paddleKiAuraP2.update(s.rightPaddle, true, s.paddleHitFlashP2 > 0, delta);
    }

    public updateTezukaEffects (delta: number): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        let proximity = 0;

        const strongPull = s.hasImprintedBallEffect();

        // La zona se aplica al jugador que recibe la bola y la tiene activa.
        // No se usa un único `tezukaPlayer`: verde y blanca pueden tener Tezuka
        // al mismo tiempo y una habilidad no debe desactivar la otra.
        if (body.velocity.x < 0 && s.tezukaZone.isTezukaZoneActive(1))
        {
            proximity = s.tezukaZone.applyZoneEffect(s.ball, s.leftPaddle, delta, 1, strongPull);
            if (strongPull && proximity >= 0.45)
            {
                s.cancelImprintedBallEffects();
            }
            this.updateSuctionVisual(s.leftPaddle, proximity, delta);
        }
        else if (body.velocity.x > 0 && s.tezukaZone.isTezukaZoneActive(2))
        {
            proximity = s.tezukaZone.applyZoneEffect(s.ball, s.rightPaddle, delta, 2, strongPull);
            if (strongPull && proximity >= 0.45)
            {
                s.cancelImprintedBallEffects();
            }
            this.updateSuctionVisual(s.rightPaddle, proximity, delta);
        }
        else
        {
            s.tezukaCyclone.clearZone();
        }

        // La animación de activación de la Phantom se actualiza siempre,
        // aunque la Tezuka Zone no esté atrayendo la bola.
        s.tezukaCyclone.updatePhantomBurst(delta);
    }

    public updateSuctionVisual (paddle: Phaser.Physics.Arcade.Image, proximity: number, delta: number): void
    {
        const s = this.scene;
        const entered = proximity > 0 && !s.suctionInside;
        s.suctionInside = proximity > 0;

        if (proximity <= 0)
        {
            s.tezukaCyclone.clearZone();
            return;
        }

        const faceX = paddle.x < GAME_WIDTH / 2
            ? paddle.x + (PADDLE_WIDTH / 2)
            : paddle.x - (PADDLE_WIDTH / 2);

        if (entered)
        {
            s.tezukaCyclone.triggerEntryPulse(faceX, paddle.y);
        }

        s.tezukaCyclone.update(
            paddle,
            s.ball,
            proximity,
            delta,
            s.tezukaZone.getInfluenceWidth()
        );
    }
}
