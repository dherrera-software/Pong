import type { GameScene } from './scene-api';
import { combineInputs, updatePlayerPaddle } from '../../ui/player-controls';

/** Traducción de teclado + táctil a movimiento de paletas (incluye congelación). */
export class InputController
{
    constructor (private readonly scene: GameScene)
    {
    }

    public updatePaddles (delta: number): void
    {
        const s = this.scene;
        const wonderBoost = s.isPinkWonderCastleBoostActive();
        const p1Boost = wonderBoost && s.paddleSkinP1 === 'pink' ? 1.2 : 1;
        const p2Boost = wonderBoost && s.paddleSkinP2 === 'pink' ? 1.2 : 1;

        if (s.mode === 'cpu')
        {
            const p1 = combineInputs(
                s.keys.UP.isDown || s.keys.W.isDown,
                s.keys.DOWN.isDown || s.keys.S.isDown,
                s.touchInput.p1
            );
            updatePlayerPaddle(s.leftPaddle, p1.up, p1.down, p1Boost);
            s.cpuAI?.update(delta, s.ball, s.currentBallSpeed);
        }
        else
        {
            const p1 = combineInputs(
                s.keys.W.isDown,
                s.keys.S.isDown,
                s.touchInput.p1
            );
            const p2 = combineInputs(
                s.keys.UP.isDown,
                s.keys.DOWN.isDown,
                s.touchInput.p2
            );

            const frozenPlayer = s.iceAbilities.isFrozen() ? s.iceAbilities.getFrozenPlayer() : null;
            const p1Frozen = frozenPlayer === 1;
            const p2Frozen = frozenPlayer === 2;

            updatePlayerPaddle(s.leftPaddle, p1Frozen ? false : p1.up, p1Frozen ? false : p1.down, p1Boost);
            updatePlayerPaddle(s.rightPaddle, p2Frozen ? false : p2.up, p2Frozen ? false : p2.down, p2Boost);
        }
    }
}
