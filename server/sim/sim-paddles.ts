import { ABILITIES } from '../../src/game/config/abilities';
import {
    GAME_HEIGHT,
    MATCH_DURATION_MS,
    PADDLE_HEIGHT,
    PLAYER_MAX_SPEED,
    PLAYER_SPEED,
} from '../../src/game/config/gameplay';
import type { ServerMatchSim } from './server-match-sim';

export interface PlayerNetInput {
    up: boolean;
    down: boolean;
    y?: number;
    receivedAt: number;
}

/**
 * Actualiza velocidad y posición legal de ambas paletas en `ServerMatchSim`.
 * Extraído para mantener `server-match-sim.ts` por debajo de 500 líneas.
 */
export function updateSymmetricPaddles(
    s: ServerMatchSim,
    inputs: Record<1 | 2, PlayerNetInput>,
    delta: number,
    now: number
): void {
    const tNow = s.time.now;
    s.redAbilities.clearExpiredStun(tNow);
    const timeProgress = s.isSuddenDeath ? 1 : Math.min(1, Math.max(0, s.elapsedMs / MATCH_DURATION_MS));
    const baseRamp = 1 + ((PLAYER_MAX_SPEED / PLAYER_SPEED) - 1) * timeProgress;
    const wonderBoost = s.isPinkWonderCastleBoostActive();
    const frozenPlayer = s.iceAbilities.isFrozen() ? s.iceAbilities.getFrozenPlayer() : null;

    for (const p of [1, 2] as const) {
        const skin = p === 1 ? s.paddleSkinP1 : s.paddleSkinP2;
        const oppBlue = p === 1 ? 2 : 1;
        const paddle = p === 1 ? s.leftPaddle : s.rightPaddle;
        const raw = inputs[p];
        const invert = s.blue.shouldInvertOpponentControls() && s.blueAbilities.getBluePlayer() === oppBlue;
        const up = invert ? raw.down : raw.up;
        const down = invert ? raw.up : raw.down;
        const blocked = frozenPlayer === p || s.redAbilities.isStunned(p, tNow);
        const boost = baseRamp
            * (wonderBoost && skin === 'pink' ? 1.3 : 1)
            * (skin === 'red' && s.redAbilities.isEnabled() ? (1 + ABILITIES.RED.SPLIT_STEP_SPEED_BOOST) : 1)
            * (s.grayAbilities.isGrayPlayer(p) ? (1 + ABILITIES.GRAY.PADDLE_SPEED_BOOST) : 1)
            * (skin === 'gold' && s.entakuAbilities.isEntakuPlayer(p) ? (1 + ABILITIES.GOLD.PADDLE_SPEED_BOOST_STAR_BIBLE) : 1)
            * (s.darkGreenAbilities.isDarkGreenPlayer(p) ? (1 + ABILITIES.DARK_GREEN.PADDLE_SPEED_BOOST) : 1)
            * (s.blueAbilities.isBluePlayer(p) ? (1 + ABILITIES.BLUE.PADDLE_SPEED_BOOST) : 1)
            * s.blackAbilities.getKaWeakenMultiplier(p, tNow)
            * s.ballPhysics.getHadoukyuPaddleSpeedMultiplier(p)
            * s.redAbilities.getOpponentSlowMultiplier(p);
        const speed = blocked ? 0 : Math.min(PLAYER_MAX_SPEED, PLAYER_SPEED * boost);
        if (p === 1) s.currentP1Speed = speed;
        else s.currentP2Speed = speed;

        const dir = blocked ? 0 : (Number(down) - Number(up));
        paddle.body!.setVelocityY(dir * speed);

        if (!blocked && typeof raw.y === 'number' && Number.isFinite(raw.y)) {
            const ageMs = now - raw.receivedAt;
            const halfH = PADDLE_HEIGHT / 2;
            const targetY = Math.max(halfH, Math.min(GAME_HEIGHT - halfH, raw.y));
            const diff = targetY - paddle.y;
            if (dir !== 0) {
                if (ageMs > 120 || Math.abs(diff) <= 0.5) raw.y = undefined;
                else if (Math.sign(diff) === dir || Math.abs(diff) > 36) {
                    const maxStep = Math.min(95, Math.max(48, speed * (delta / 1000) * 2.5));
                    paddle.setY(paddle.y + Math.max(-maxStep, Math.min(maxStep, diff)));
                    if (Math.abs(diff) <= maxStep) raw.y = undefined;
                }
            } else if (ageMs > 250 || Math.abs(diff) <= 0.5) {
                raw.y = undefined;
            } else {
                const maxStep = Math.min(95, Math.max(48, speed * (delta / 1000) * 2.5));
                paddle.setY(paddle.y + Math.max(-maxStep, Math.min(maxStep, diff)));
                if (Math.abs(diff) <= maxStep) raw.y = undefined;
            }
        }
    }
}
