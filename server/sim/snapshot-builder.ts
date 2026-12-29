import type { GameSnapshotPayload } from '../../shared/online-protocol';
import { ABILITIES } from '../../src/game/config/abilities';
import type { GameScene } from '../../src/game/scenes/game/scene-api';

function clamp(v: number, min: number, max: number): number {
    if (!Number.isFinite(v)) return min;
    return v < min ? min : (v > max ? max : v);
}

function safeColorInt(v: number): number {
    if (!Number.isFinite(v)) return 0xffffff;
    return (Math.trunc(v) >>> 0) & 0xffffff;
}

export function buildAuthoritativeSnapshot(
    s: GameScene & {
        currentP1Speed: number;
        currentP2Speed: number;
        isAudioSuppressed?: boolean;
        tezuka?: { getActiveZoneState(): { player: 1 | 2; proximity: number } | null };
    },
    seq: number
): GameSnapshotPayload {
    const body = s.ball.body as unknown as { velocity: { x: number; y: number } };
    const frozenPlayer = s.iceAbilities.isFrozen() ? s.iceAbilities.getFrozenPlayer() : null;
    const permTarget = s.redAbilities.getBloodshotPermTarget();
    const permStacks = s.redAbilities.getBloodshotPermStacks();
    const bluePlayer = s.blueAbilities.getBluePlayer();
    const shouldInvertBlue = s.blueAbilities.isEnabled() && s.elapsedMs >= ABILITIES.BLUE.YIPS_INVERT_AFTER_MS;

    const crystals = s.iceAbilities.isEnabled()
        ? s.iceAbilities.getCrystals().slice(0, 20).map((c, idx) => ({
            id: idx,
            x: clamp(Math.round(c.x * 10) / 10, -500, 2000),
            y: clamp(Math.round(c.y * 10) / 10, -500, 2000),
            variant: clamp(idx, 0, 16),
        }))
        : [];

    const synchroActive = s.yellowAbilities.isEnabled() && s.synchroClone.isActive();
    const synchroOwner = s.yellowAbilities.getYellowPlayer();
    const synchroImg = s.synchroClone.getImage();
    const entakuState = s.entaku.getVisualState();
    const habuState = s.purple.getVisualState();
    const roundPt = (p: { x: number; y: number }) => ({
        x: clamp(Math.round(p.x * 10) / 10, -500, 2000),
        y: clamp(Math.round(p.y * 10) / 10, -500, 2000),
    });

    const tezukaState = s.tezuka?.getActiveZoneState() ?? null;
    const knuckleActive = s.redAbilities.isKnuckleActive();
    const snapshot: GameSnapshotPayload = {
        seq,
        ball: {
            x: clamp(Math.round(s.ball.x * 10) / 10, -500, 2000),
            y: clamp(Math.round(s.ball.y * 10) / 10, -500, 2000),
            vx: clamp(Math.round(body.velocity.x), -4000, 4000),
            vy: clamp(Math.round(body.velocity.y), -4000, 4000),
            visible: s.ball.visible,
            alpha: clamp(Math.round(s.ball.alpha * 100) / 100, 0, 1),
            tint: safeColorInt(s.ball.tintTopLeft),
        },
        p1: {
            x: clamp(Math.round(s.leftPaddle.x), -500, 2000),
            y: clamp(Math.round(s.leftPaddle.y * 10) / 10, -500, 2000),
            tint: safeColorInt(s.leftPaddle.tintTopLeft),
            hitFlash: Math.round(clamp(s.paddleHitFlashP1 / 180, 0, 1) * 100) / 100,
            frozen: frozenPlayer === 1,
            bloodStacks: permTarget === 1 ? clamp(Math.trunc(permStacks), 0, 10) : 0,
            speed: clamp(Math.round(s.currentP1Speed), 0, 2000),
            stunned: s.redAbilities.isStunned(1, s.time.now),
        },
        p2: {
            x: clamp(Math.round(s.rightPaddle.x), -500, 2000),
            y: clamp(Math.round(s.rightPaddle.y * 10) / 10, -500, 2000),
            tint: safeColorInt(s.rightPaddle.tintTopLeft),
            hitFlash: Math.round(clamp(s.paddleHitFlashP2 / 180, 0, 1) * 100) / 100,
            frozen: frozenPlayer === 2,
            bloodStacks: permTarget === 2 ? clamp(Math.trunc(permStacks), 0, 10) : 0,
            speed: clamp(Math.round(s.currentP2Speed), 0, 2000),
            stunned: s.redAbilities.isStunned(2, s.time.now),
        },
        scoreP1: clamp(Math.trunc(s.player1Score), 0, 999),
        scoreP2: clamp(Math.trunc(s.player2Score), 0, 999),
        timerLabel: String(s.hud.timer.text ?? '').slice(0, 24),
        statusText: String(s.hud.status.text ?? '').slice(0, 64),
        statusColor: (typeof s.hud.status.style.color === 'string' ? s.hud.status.style.color : '#888888').slice(0, 24),
        suddenDeath: s.isSuddenDeath,
        elapsedMs: clamp(Math.round(s.elapsedMs), 0, 3_600_000),
        isServing: s.isServing,
        countdown: {
            active: s.isCountdown,
            label: String(s.countdownText?.text ?? '3').slice(0, 8),
            mode: s.countdownMode,
        },
        paused: s.isPaused,
        crystals,
        darkGreenClones: s.darkGreen.getCloneStates().slice(0, 10).map((c) => ({
            x: clamp(Math.round(c.x * 10) / 10, -500, 2000),
            y: clamp(Math.round(c.y * 10) / 10, -500, 2000),
            owner: c.owner,
        })),
        synchro: synchroActive && synchroOwner
            ? {
                active: true,
                owner: synchroOwner,
                x: clamp(Math.round(synchroImg.x), -500, 2000),
                y: clamp(Math.round(synchroImg.y * 10) / 10, -500, 2000),
            }
            : null,
        flags: {
            audioSuppressed: Boolean(s.isAudioSuppressed || s.blue.isSilenceActive()),
            invertP1: shouldInvertBlue && bluePlayer === 2,
            invertP2: shouldInvertBlue && bluePlayer === 1,
            kaActive: s.blackAbilities.isKaShotActive(),
            hadoukyuActive: s.hadoukyuAura.isActive(),
            habuActive: s.purpleAbilities.isHabuActive(),
            entakuActive: s.entakuAbilities.isEntakuActive(),
            moonVolleyActive: s.yellowAbilities.isMoonVolleyActive(),
            zeroShikiActive: s.zeroShiki.isActive(),
            tezukaP1: s.tezukaZone.isEnabled(1),
            tezukaP2: s.tezukaZone.isEnabled(2),
            tezukaInside: s.suctionInside,
            raiActive: s.blackAbilities.isRaiShotActive() || (s.randomWhiteManager?.isRaiShotActive() ?? false),
            ballHidden: !s.ball.visible || s.brown.isHidingBall(),
            ...(knuckleActive ? { knuckleActive: true } : {}),
            ...(s.purpleAbilities.isBigBangActive() ? { bigBangActive: true } : {}),
            ...(s.purple.isBigBangBoosted() ? { bigBangBoosted: true } : {}),
        },
    };
    if (tezukaState) snapshot.tezuka = tezukaState;
    if (entakuState) {
        snapshot.entaku = {
            phase: entakuState.phase,
            originX: clamp(Math.round(entakuState.originX * 10) / 10, -500, 2000),
            originY: clamp(Math.round(entakuState.originY * 10) / 10, -500, 2000),
            vx: clamp(Math.round(entakuState.vx), -4000, 4000),
            vy: clamp(Math.round(entakuState.vy), -4000, 4000),
            chargeProgress: Math.round(clamp(entakuState.chargeProgress, 0, 1) * 1000) / 1000,
            flightProgress: Math.round(clamp(entakuState.flightProgress, 0, 1) * 1000) / 1000,
        };
    }
    if (habuState) {
        snapshot.habu = {
            id: Math.max(0, Math.trunc(habuState.id)),
            segIndex: clamp(Math.trunc(habuState.segIndex), 0, 3),
            segProgress: Math.round(clamp(habuState.segProgress, 0, 1) * 1000) / 1000,
            segments: habuState.segments.slice(0, 4).map((seg) => ({
                p0: roundPt(seg.p0),
                p1: roundPt(seg.p1),
                p2: roundPt(seg.p2),
                p3: roundPt(seg.p3),
                durationMs: clamp(Math.round(seg.durationMs), 1, 5000),
                flashAtEnd: Boolean(seg.flashAtEnd),
            })),
        };
    }
    return snapshot;
}
