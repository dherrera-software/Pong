import type { GameScene } from './scene-api';
import { combineInputs, updatePlayerPaddle } from '../../ui/player-controls';
import { ABILITIES } from '../../config/abilities';
import { GAME_HEIGHT, MATCH_DURATION_MS, PADDLE_HEIGHT, PLAYER_MAX_SPEED, PLAYER_SPEED } from '../../config/gameplay';

/** Traducción de teclado + táctil a movimiento de paletas (incluye congelación/buffs/stun). */
export class InputController
{
    constructor (private readonly scene: GameScene)
    {
    }

    private getShukuchihoBoost(player: 1 | 2, dir: -1 | 0 | 1): number {
        const s = this.scene;
        const purplePlayer = s.purpleAbilities.getPurplePlayer();
        if (!s.purpleAbilities.isEnabled() || purplePlayer !== player) return 1;
        if (!s.purpleAbilities.isShukuchihoReady()) {
            // si no está lista, reset dir cuando suelta
            if (dir === 0) s.purpleAbilities.setShukuchihoDir(0);
            return 1;
        }

        const prev = s.purpleAbilities.getShukuchihoDir();
        if (dir === 0) {
            // soltar no cancela, pero no da boost
            return 1;
        }
        if (prev === 0) {
            s.purpleAbilities.setShukuchihoDir(dir);
            return 1 + ABILITIES.PURPLE.SHUKUCHIHO_SPEED_BOOST;
        }
        if (prev === dir) {
            return 1 + ABILITIES.PURPLE.SHUKUCHIHO_SPEED_BOOST;
        }
        // Cambió dirección mientras mantenía => cancela hasta próximo retorno del adversario.
        s.purpleAbilities.cancelShukuchiho();
        return 1;
    }

    public updatePaddles (delta: number): void
    {
        const s = this.scene;
        const now = s.time.now;
        s.redAbilities.clearExpiredStun(now);

        const timeProgress = s.isSuddenDeath
            ? 1
            : Math.min(1, Math.max(0, s.elapsedMs / MATCH_DURATION_MS));
        const baseRamp = 1 + ((PLAYER_MAX_SPEED / PLAYER_SPEED) - 1) * timeProgress;

        const wonderBoost = s.isPinkWonderCastleBoostActive();
        const redBoostP1 = s.paddleSkinP1 === 'red' && s.redAbilities.isEnabled() ? (1 + ABILITIES.RED.SPLIT_STEP_SPEED_BOOST) : 1;
        const redBoostP2 = s.paddleSkinP2 === 'red' && s.redAbilities.isEnabled() ? (1 + ABILITIES.RED.SPLIT_STEP_SPEED_BOOST) : 1;
        const grayBoostP1 = s.grayAbilities.isGrayPlayer(1) ? (1 + ABILITIES.GRAY.PADDLE_SPEED_BOOST) : 1;
        const grayBoostP2 = s.grayAbilities.isGrayPlayer(2) ? (1 + ABILITIES.GRAY.PADDLE_SPEED_BOOST) : 1;
        const goldBoostP1 = s.paddleSkinP1 === 'gold' && s.entakuAbilities.isEntakuPlayer(1)
            ? (1 + ABILITIES.GOLD.PADDLE_SPEED_BOOST_STAR_BIBLE)
            : 1;
        const goldBoostP2 = s.paddleSkinP2 === 'gold' && s.entakuAbilities.isEntakuPlayer(2)
            ? (1 + ABILITIES.GOLD.PADDLE_SPEED_BOOST_STAR_BIBLE)
            : 1;
        const darkGreenBoostP1 = s.darkGreenAbilities.isDarkGreenPlayer(1)
            ? (1 + ABILITIES.DARK_GREEN.PADDLE_SPEED_BOOST)
            : 1;
        const darkGreenBoostP2 = s.darkGreenAbilities.isDarkGreenPlayer(2)
            ? (1 + ABILITIES.DARK_GREEN.PADDLE_SPEED_BOOST)
            : 1;
        const blueBoostP1 = s.blueAbilities.isBluePlayer(1)
            ? (1 + ABILITIES.BLUE.PADDLE_SPEED_BOOST)
            : 1;
        const blueBoostP2 = s.blueAbilities.isBluePlayer(2)
            ? (1 + ABILITIES.BLUE.PADDLE_SPEED_BOOST)
            : 1;
        const kaMultP1 = s.blackAbilities.getKaWeakenMultiplier(1, now);
        const kaMultP2 = s.blackAbilities.getKaWeakenMultiplier(2, now);
        const hadoukyuSpeedP1 = s.getHadoukyuPaddleSpeedMultiplier(1);
        const hadoukyuSpeedP2 = s.getHadoukyuPaddleSpeedMultiplier(2);
        const p1BoostBase = baseRamp * (wonderBoost && s.paddleSkinP1 === 'pink' ? 1.3 : 1) * redBoostP1 * grayBoostP1 * goldBoostP1 * darkGreenBoostP1 * blueBoostP1 * kaMultP1 * hadoukyuSpeedP1 * s.redAbilities.getOpponentSlowMultiplier(1);
        const p2BoostBase = baseRamp * (wonderBoost && s.paddleSkinP2 === 'pink' ? 1.3 : 1) * redBoostP2 * grayBoostP2 * goldBoostP2 * darkGreenBoostP2 * blueBoostP2 * kaMultP2 * hadoukyuSpeedP2 * s.redAbilities.getOpponentSlowMultiplier(2);

        if (s.mode === 'cpu')
        {
            const p1 = combineInputs(
                s.keys.UP.isDown || s.keys.W.isDown,
                s.keys.DOWN.isDown || s.keys.S.isDown,
                s.touchInput.p1
            );
            const invertP1 = s.blue.shouldInvertOpponentControls() && s.blueAbilities.getBluePlayer() === 2;
            const p1Up = invertP1 ? p1.down : p1.up;
            const p1Down = invertP1 ? p1.up : p1.down;
            const p1Dir = (p1Down ? 1 : 0) + (p1Up ? -1 : 0) as -1 | 0 | 1;
            const shukuP1 = this.getShukuchihoBoost(1, p1Dir);
            const p1Stunned = s.redAbilities.isStunned(1, now);
            updatePlayerPaddle(s.leftPaddle, p1Stunned ? false : p1Up, p1Stunned ? false : p1Down, p1BoostBase * shukuP1);

            const p2Stunned = s.redAbilities.isStunned(2, now);
            s.cpuAI?.setSpeedMultiplier(s.redAbilities.getOpponentSlowMultiplier(2));
            if (p2Stunned) {
                const body = s.rightPaddle.body as Phaser.Physics.Arcade.Body;
                body.setVelocityY(0);
            } else {
                s.cpuAI?.update(delta, s.ball, s.currentBallSpeed);
            }
        }
        else
        {
            const isOnline = s.mode === 'online';
            const p1 = isOnline
                ? combineInputs(
                    s.keys.W.isDown || s.keys.UP.isDown,
                    s.keys.S.isDown || s.keys.DOWN.isDown,
                    s.touchInput.p1
                )
                : combineInputs(
                    s.keys.W.isDown,
                    s.keys.S.isDown,
                    s.touchInput.p1
                );
            const p2 = isOnline
                ? s.getRemoteInput()
                : combineInputs(
                    s.keys.UP.isDown,
                    s.keys.DOWN.isDown,
                    s.touchInput.p2
                );

            const invertP1 = s.blue.shouldInvertOpponentControls() && s.blueAbilities.getBluePlayer() === 2;
            const invertP2 = s.blue.shouldInvertOpponentControls() && s.blueAbilities.getBluePlayer() === 1;
            const p1Up = invertP1 ? p1.down : p1.up;
            const p1Down = invertP1 ? p1.up : p1.down;
            const p2Up = invertP2 ? p2.down : p2.up;
            const p2Down = invertP2 ? p2.up : p2.down;

            const frozenPlayer = s.iceAbilities.isFrozen() ? s.iceAbilities.getFrozenPlayer() : null;
            const p1Blocked = frozenPlayer === 1 || s.redAbilities.isStunned(1, now);
            const p2Blocked = frozenPlayer === 2 || s.redAbilities.isStunned(2, now);

            const p1Dir = (p1Down ? 1 : 0) + (p1Up ? -1 : 0) as -1 | 0 | 1;
            const p2Dir = (p2Down ? 1 : 0) + (p2Up ? -1 : 0) as -1 | 0 | 1;
            const shukuP1 = this.getShukuchihoBoost(1, p1Blocked ? 0 : p1Dir);
            const shukuP2 = this.getShukuchihoBoost(2, p2Blocked ? 0 : p2Dir);

            s.currentP2Speed = p2Blocked ? 0 : Math.min(PLAYER_MAX_SPEED, PLAYER_SPEED * p2BoostBase * shukuP2);

            updatePlayerPaddle(s.leftPaddle, p1Blocked ? false : p1Up, p1Blocked ? false : p1Down, p1BoostBase * shukuP1);
            updatePlayerPaddle(s.rightPaddle, p2Blocked ? false : p2Up, p2Blocked ? false : p2Down, p2BoostBase * shukuP2);

            // Sincronización de posición P2 enviada por el invitado (acotada por velocidad legal).
            if (isOnline && !p2Blocked && 'y' in p2 && typeof p2.y === 'number' && Number.isFinite(p2.y))
            {
                const remoteAge = performance.now() - (p2 as { receivedAt?: number }).receivedAt!;
                if (remoteAge <= 250)
                {
                    const halfH = PADDLE_HEIGHT / 2;
                    const targetY = Math.max(halfH, Math.min(GAME_HEIGHT - halfH, p2.y));
                    const diff = targetY - s.rightPaddle.y;
                    if (Math.abs(diff) > 0.5)
                    {
                        const maxStep = Math.min(95, Math.max(48, s.currentP2Speed * (delta / 1000) * 2.5));
                        const step = Math.max(-maxStep, Math.min(maxStep, diff));
                        s.rightPaddle.setY(s.rightPaddle.y + step);
                        (s.rightPaddle.body as Phaser.Physics.Arcade.Body).updateFromGameObject();
                    }
                }
            }
        }
    }
}
