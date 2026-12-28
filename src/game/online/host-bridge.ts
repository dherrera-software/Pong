import { onlineClient, type GameFxEvent, type GameSnapshotPayload, type ServerMessage } from './client';
import { isAudioSuppressed } from '../audio/sound';
import { ABILITIES } from '../config/abilities';
import type { GameScene } from '../scenes/game/scene-api';

const SNAPSHOT_INTERVAL_MS = 33; // ~30 Hz

function clamp(v: number, min: number, max: number): number
{
    if (!Number.isFinite(v)) return min;
    return v < min ? min : (v > max ? max : v);
}

function safeColorInt(v: number): number
{
    if (!Number.isFinite(v)) return 0xffffff;
    return (Math.trunc(v) >>> 0) & 0xffffff;
}

/**
 * Puente de red del Host autoritativo en `Game`:
 * - Recibe `guest_input` del invitado y lo expone a `InputController`.
 * - Emite `game_snapshot` y cola de `game_fx` hacia el invitado.
 * - Gestiona `pause_state` sincronizada y `peer_disconnected`.
 */
export class HostBridge
{
    private remoteInput: { up: boolean; down: boolean; y?: number; receivedAt: number } = { up: false, down: false, receivedAt: 0 };
    private fxQueue: GameFxEvent[] = [];
    private snapshotAccumMs = 0;
    private seq = 0;
    private lastScoreKey = '';
    private lastCountdownKey = '';
    private lastVelKey = '';
    private unsubscribeMsg: (() => void) | null = null;
    private disconnectedHandled = false;

    constructor (
        private readonly scene: GameScene,
        private readonly onRemoteRai: () => void,
        private readonly onPauseState: (paused: boolean, byNickname: string) => void,
        private readonly onPeerDisconnected: (nickname: string) => void
    )
    {
        this.unsubscribeMsg = onlineClient.onMessage((msg) => this.handleMessage(msg));
    }

    public getRemoteInput (): { up: boolean; down: boolean; y?: number; receivedAt: number }
    {
        return this.remoteInput;
    }

    public clearRemoteY (): void
    {
        this.remoteInput.y = undefined;
    }

    public queueFx (event: GameFxEvent): void
    {
        if (this.fxQueue.length >= 24)
        {
            this.fxQueue.shift();
        }
        this.fxQueue.push(event);
    }

    public flushNow (): void
    {
        this.sendSnapshot();
        this.flushFx();
    }

    public update (delta: number): void
    {
        if (!onlineClient.isConnected()) return;

        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const scoreKey = `${s.player1Score}:${s.player2Score}:${s.isPaused ? 1 : 0}`;
        const cdKey = `${s.isCountdown ? 1 : 0}:${s.countdownText?.text ?? ''}`;
        const velKey = `${Math.sign(body.velocity.x)}:${Math.sign(body.velocity.y)}:${s.isServing ? 1 : 0}`;
        const urgent = scoreKey !== this.lastScoreKey || cdKey !== this.lastCountdownKey || velKey !== this.lastVelKey;

        this.snapshotAccumMs += delta;
        if (urgent || this.snapshotAccumMs >= SNAPSHOT_INTERVAL_MS)
        {
            this.snapshotAccumMs = 0;
            this.lastScoreKey = scoreKey;
            this.lastCountdownKey = cdKey;
            this.lastVelKey = velKey;
            this.sendSnapshot();
        }

        if (this.fxQueue.length > 0)
        {
            this.flushFx();
        }
    }

    private handleMessage (msg: ServerMessage): void
    {
        switch (msg.type)
        {
            case 'guest_input':
                this.remoteInput.up = msg.input.up;
                this.remoteInput.down = msg.input.down;
                if (typeof msg.input.y === 'number' && Number.isFinite(msg.input.y))
                {
                    this.remoteInput.y = msg.input.y;
                    this.remoteInput.receivedAt = performance.now();
                }
                if (msg.input.rai)
                {
                    this.remoteInput.y = undefined;
                    this.onRemoteRai();
                }
                break;
            case 'pause_state':
                this.onPauseState(msg.state.paused, msg.state.byNickname);
                this.flushNow();
                break;
            case 'peer_disconnected':
            case 'room_closed':
                if (!this.disconnectedHandled)
                {
                    this.disconnectedHandled = true;
                    const nick = msg.type === 'peer_disconnected' ? msg.nickname : 'RIVAL';
                    this.onPeerDisconnected(nick);
                }
                break;
            default:
                break;
        }
    }

    private flushFx (): void
    {
        if (this.fxQueue.length === 0) return;
        const batch = this.fxQueue.splice(0, 24);
        onlineClient.sendGameFx(batch);
    }

    private sendSnapshot (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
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

        const snapshot: GameSnapshotPayload = {
            seq: ++this.seq,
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
                audioSuppressed: isAudioSuppressed(),
                invertP1: shouldInvertBlue && bluePlayer === 2,
                invertP2: shouldInvertBlue && bluePlayer === 1,
                kaActive: s.blackAbilities.isKaShotActive(),
                hadoukyuActive: s.ball.tintTopLeft === ABILITIES.ORANGE.HADOUKYU_TINT,
                habuActive: s.purpleAbilities.isHabuActive(),
                entakuActive: s.entakuAbilities.isEntakuActive(),
                moonVolleyActive: s.yellowAbilities.isMoonVolleyActive(),
                zeroShikiActive: s.zeroShiki.isActive(),
                tezukaP1: s.tezukaZone.isEnabled(1),
                tezukaP2: s.tezukaZone.isEnabled(2),
                tezukaInside: s.suctionInside,
                raiActive: s.blackAbilities.isRaiShotActive() || (s.randomWhiteManager?.isRaiShotActive() ?? false),
                ballHidden: !s.ball.visible || s.brown.isHidingBall(),
            },
        };

        onlineClient.sendGameSnapshot(snapshot);
    }

    public destroy (): void
    {
        this.unsubscribeMsg?.();
        this.unsubscribeMsg = null;
        this.fxQueue.length = 0;
    }
}
