import { Scene } from 'phaser';
import { playMusic, playSfx, setAudioSuppressed } from '../audio/sound';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RETRO_FONT } from '../config/gameplay';
import { PaddleKiAura } from '../effects/paddle-aura';
import { BallTrail } from '../effects/ball-trail';
import { createCourtObjects } from '../logic/court';
import { onlineClient, type GameSnapshotPayload, type ServerMessage } from '../online/client';
import { GuestFxPlayer } from '../online/guest-fx';
import { GuestInputController } from '../online/guest-input';
import { GuestBallInterpolator } from '../online/guest-ball';
import { initParticlesSafely } from '../particles';
import type { GameSettings, MatchType, PaddleSkin } from '../types';
import { createHud, type HudElements } from '../ui/hud';
import { bindFullscreenKey, createGameTextures, drawNeonGrid } from '../ui/neon';
import { createPauseMenu, type PauseMenu } from '../ui/pause-menu';
import { createPlayerControls } from '../ui/player-controls';
import {
    clearOrientationCallbacks,
    hideNavigationControls,
    hideTouchControls,
    initOrientationLock,
    initPauseButton,
    initTouchControls,
    setTouchZoneInverted,
    showNavigationControls,
    showTouchControls,
} from '../ui/touch-controls';

/**
 * Escena dedicada al cliente Invitado en modo Online.
 * - Captura únicamente el input local (W/S o ↑/↓, Rai con W+S / ↑+↓, táctil 1P).
 * - Recibe `game_snapshot` y `game_fx` del host y reproduce cancha, marcador,
 *   contador, pausa, clones, cristales, Yips y todos los efectos neón/SFX.
 */
export class OnlineGuestGame extends Scene
{
    private matchType: MatchType = 'classic';
    private localPlayer: 1 | 2 = 2;
    private paddleSkinP1: PaddleSkin = 'white';
    private paddleSkinP2: PaddleSkin = 'cyan';
    private hostNickname = 'HOST';
    private guestNickname = 'GUEST';

    private leftPaddle!: Phaser.Physics.Arcade.Image;
    private rightPaddle!: Phaser.Physics.Arcade.Image;
    private ball!: Phaser.Physics.Arcade.Image;
    private auraP1!: PaddleKiAura;
    private auraP2!: PaddleKiAura;
    private ballTrail!: BallTrail;
    private fxPlayer!: GuestFxPlayer;
    private hud!: HudElements;
    private pauseMenu!: PauseMenu;
    private keys!: ReturnType<typeof createPlayerControls>;
    private sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

    private countdownBg?: Phaser.GameObjects.Rectangle;
    private countdownText?: Phaser.GameObjects.Text;
    private disconnectOverlay?: Phaser.GameObjects.Container;

    private latestSnap: GameSnapshotPayload | null = null;
    private guestInput!: GuestInputController;
    private ballInterp = new GuestBallInterpolator();
    private localPaused = false;
    private leaving = false;
    private disconnected = false;
    private invertVisual = false;
    private unsubscribeMsg: (() => void) | null = null;

    constructor ()
    {
        super('OnlineGuestGame');
    }

    init (data: Partial<GameSettings> = {}): void
    {
        this.matchType = data.matchType ?? 'classic';
        this.localPlayer = data.onlineRole === 'host' ? 1 : 2;
        this.paddleSkinP1 = data.paddleSkinP1 ?? 'white';
        this.paddleSkinP2 = data.paddleSkinP2 ?? 'cyan';
        this.hostNickname = data.hostNickname ?? 'HOST';
        this.guestNickname = data.guestNickname ?? 'GUEST';
        this.latestSnap = null;
        this.ballInterp = new GuestBallInterpolator();
        this.localPaused = false;
        this.leaving = false;
        this.disconnected = false;
        this.invertVisual = false;
        this.countdownBg = undefined;
        this.countdownText = undefined;
        this.disconnectOverlay = undefined;
    }

    create (): void
    {
        this.cameras.main.setBackgroundColor(COLORS.background);
        this.cameras.main.fadeIn(180, 0, 0, 0);
        drawNeonGrid(this);
        createGameTextures(this);

        this.ballTrail = new BallTrail(this, 5, 5);
        try
        {
            const particles = initParticlesSafely(this);
            this.sparkEmitter = particles.spark;
        }
        catch
        {
            this.sparkEmitter = undefined;
        }

        const court = createCourtObjects(this);
        this.leftPaddle = court.leftPaddle;
        this.rightPaddle = court.rightPaddle;
        this.ball = court.ball;

        this.auraP1 = new PaddleKiAura(this, this.paddleSkinP1);
        this.auraP2 = new PaddleKiAura(this, this.paddleSkinP2);
        this.fxPlayer = new GuestFxPlayer(
            this,
            this.ball,
            this.sparkEmitter,
            this.paddleSkinP1 === 'yellow' ? 1 : 2
        );

        this.hud = createHud(this, 'online', '', this.matchType, {
            p1: this.hostNickname,
            p2: this.guestNickname,
        });
        this.keys = createPlayerControls(this);
        this.guestInput = new GuestInputController(this.keys, this.localPlayer);

        setAudioSuppressed(false);
        playMusic(this, 'gameplay_theme');

        this.pauseMenu = createPauseMenu(this, {
            onContinue: () => this.requestPauseToggle(false),
            onRestart: () => this.leaveRoomToMenu(),
            onMenu: () => this.leaveRoomToMenu(),
        });
        this.pauseMenu.setOnlineMode(true);

        bindFullscreenKey(this);

        this.input.keyboard!.addKey('P').on('down', () => this.requestPauseToggle(!this.localPaused));
        this.input.keyboard!.addKey('ESC').on('down', () => {
            if (this.disconnected) this.leaveRoomToMenu();
            else this.requestPauseToggle(!this.localPaused);
        });
        this.input.keyboard!.on('keydown-UP', (e: KeyboardEvent) => {
            if (this.localPaused && !e.repeat) this.pauseMenu.moveSelection(-1);
        });
        this.input.keyboard!.on('keydown-W', (e: KeyboardEvent) => {
            if (this.localPaused && !e.repeat) this.pauseMenu.moveSelection(-1);
        });
        this.input.keyboard!.on('keydown-DOWN', (e: KeyboardEvent) => {
            if (this.localPaused && !e.repeat) this.pauseMenu.moveSelection(1);
        });
        this.input.keyboard!.on('keydown-S', (e: KeyboardEvent) => {
            if (this.localPaused && !e.repeat) this.pauseMenu.moveSelection(1);
        });
        this.input.keyboard!.on('keydown-ENTER', (e: KeyboardEvent) => {
            if (this.disconnected) { this.leaveRoomToMenu(); return; }
            if (this.localPaused && !e.repeat) this.pauseMenu.confirm();
        });
        this.input.keyboard!.on('keydown-SPACE', (e: KeyboardEvent) => {
            if (this.localPaused && !e.repeat) this.pauseMenu.confirm();
        });

        const touchCb = {
            onPause: () => this.requestPauseToggle(true),
            onResume: () => { /* En online el jugador decide manualmente continuar. */ },
            onTouchInput: (_player: 1 | 2, up: boolean, down: boolean) => {
                this.guestInput.setTouchInput(up, down);
            },
            rightZoneMode: 'hidden' as const,
            onRaiTap: () => this.guestInput.sendRaiTap(),
        };
        initOrientationLock(touchCb);
        initTouchControls(touchCb);
        initPauseButton(touchCb);
        hideNavigationControls();
        showTouchControls();

        this.unsubscribeMsg = onlineClient.onMessage((msg) => this.handleServerMessage(msg));
        this.events.once('shutdown', this.shutdown, this);
    }

    update (_time: number, delta: number): void
    {
        if (this.leaving || this.disconnected)
        {
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        this.guestInput.update(delta);

        const snap = this.latestSnap;
        if (this.localPlayer === 1)
        {
            this.leftPaddle.setY(this.guestInput.predictLocalPaddleY(this.leftPaddle.y, delta, snap));
        }
        else
        {
            this.rightPaddle.setY(this.guestInput.predictLocalPaddleY(this.rightPaddle.y, delta, snap));
        }
        if (!snap)
        {
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        this.ballInterp.step(this.ball, delta, snap);

        this.ball.setVisible(snap.ball.visible);
        this.ball.setAlpha(snap.ball.alpha);
        if (snap.ball.tint !== 0xffffff) this.ball.setTint(snap.ball.tint);
        else this.ball.clearTint();

        this.leftPaddle.setX(snap.p1.x);
        this.rightPaddle.setX(snap.p2.x);
        if (this.localPlayer === 1)
        {
            this.rightPaddle.setY(this.rightPaddle.y + (snap.p2.y - this.rightPaddle.y) * Math.min(1, delta / 18));
        }
        else
        {
            this.leftPaddle.setY(this.leftPaddle.y + (snap.p1.y - this.leftPaddle.y) * Math.min(1, delta / 18));
        }

        if (snap.p1.tint !== 0xffffff) this.leftPaddle.setTint(snap.p1.tint);
        else this.leftPaddle.clearTint();
        if (snap.p2.tint !== 0xffffff) this.rightPaddle.setTint(snap.p2.tint);
        else this.rightPaddle.clearTint();

        this.auraP1.update(this.leftPaddle, true, snap.p1.hitFlash > 0, delta);
        this.auraP2.update(this.rightPaddle, true, snap.p2.hitFlash > 0, delta);

        this.hud.scoreP1.setText(String(snap.scoreP1));
        this.hud.scoreP2.setText(String(snap.scoreP2));
        this.hud.timer.setText(snap.timerLabel);
        this.hud.timer.setFontSize(snap.suddenDeath ? 14 : 20);
        this.hud.timer.setColor(snap.suddenDeath ? '#ff4d00' : '#ffffff');
        this.hud.status.setText(snap.statusText);
        this.hud.status.setColor(snap.statusColor || '#888888');

        this.syncCountdown(snap.countdown.active, snap.countdown.label);

        const shouldInvertLocal = this.localPlayer === 1 ? snap.flags.invertP1 : snap.flags.invertP2;
        if (shouldInvertLocal !== this.invertVisual)
        {
            this.invertVisual = shouldInvertLocal;
            setTouchZoneInverted(1, this.invertVisual);
        }

        this.fxPlayer.applySnapshot(snap, delta, this.leftPaddle, this.rightPaddle);
        this.ballTrail.update(
            this.ball.x,
            this.ball.y,
            snap.ball.visible && !snap.isServing && !snap.paused && !snap.countdown.active
        );
    }

    private requestPauseToggle (paused: boolean): void
    {
        if (this.leaving || this.disconnected) return;
        onlineClient.sendPauseToggle(paused);
    }

    private applyPauseState (paused: boolean, byNickname: string): void
    {
        this.localPaused = paused;
        this.guestInput.setPaused(paused);
        if (paused)
        {
            this.pauseMenu.setTitle(`PAUSED BY ${byNickname.toUpperCase()}`);
            this.pauseMenu.show();
            hideTouchControls();
            showNavigationControls({
                onNavigate: (dir) => {
                    if (dir === 'up') this.pauseMenu.moveSelection(-1);
                    else if (dir === 'down') this.pauseMenu.moveSelection(1);
                },
                onSelect: () => this.pauseMenu.confirm(),
                onBack: () => this.requestPauseToggle(false),
            });
        }
        else
        {
            this.pauseMenu.hide();
            hideNavigationControls();
            showTouchControls();
        }
    }

    private syncCountdown (active: boolean, label: string): void
    {
        if (!active || this.localPaused)
        {
            this.countdownText?.destroy();
            this.countdownBg?.destroy();
            this.countdownText = undefined;
            this.countdownBg = undefined;
            return;
        }
        if (!this.countdownBg)
        {
            this.countdownBg = this.add.rectangle(400, 300, 160, 140, 0x000000, 0.85)
                .setStrokeStyle(2, 0xffffff, 0.4).setDepth(50);
        }
        if (!this.countdownText)
        {
            this.countdownText = this.add.text(400, 300, label, {
                fontFamily: RETRO_FONT,
                fontSize: 72,
                color: '#ffffff',
            }).setOrigin(0.5).setDepth(51);
        }
        else if (this.countdownText.text !== label)
        {
            this.countdownText.setText(label);
        }
    }

    private handleServerMessage (msg: ServerMessage): void
    {
        switch (msg.type)
        {
            case 'game_snapshot':
                this.latestSnap = msg.snapshot;
                this.ballInterp.onSnapshot(msg.snapshot, onlineClient.getRttMs(), this.ball);
                break;
            case 'game_fx':
                for (const ev of msg.events)
                {
                    if (ev.type === 'rai_teleport' && ev.player === this.localPlayer)
                    {
                        this.guestInput.notifyAuthoritativeTeleport(ev.toY);
                    }
                }
                this.fxPlayer.playEvents(msg.events, this.leftPaddle, this.rightPaddle);
                break;
            case 'pause_state':
                this.applyPauseState(msg.state.paused, msg.state.byNickname);
                break;
            case 'game_over':
                this.leaving = true;
                if (document.hidden)
                {
                    this.scene.start('GameOver', msg.result);
                    break;
                }
                this.cameras.main.fadeOut(320, 0, 0, 0);
                this.time.delayedCall(340, () => {
                    this.scene.start('GameOver', msg.result);
                });
                break;
            case 'peer_disconnected':
            case 'room_closed':
                if (!this.disconnected && !this.leaving)
                {
                    this.showDisconnected(msg.type === 'peer_disconnected' ? msg.nickname : this.hostNickname);
                }
                break;
            default:
                break;
        }
    }

    private showDisconnected (nickname: string): void
    {
        this.disconnected = true;
        this.pauseMenu.hide();
        hideTouchControls();
        showNavigationControls({
            onNavigate: () => {},
            onSelect: () => this.leaveRoomToMenu(),
            onBack: () => this.leaveRoomToMenu(),
        });

        const overlay = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.78).setOrigin(0);
        const panel = this.add.rectangle(400, 300, 520, 220, 0x080b18, 0.94).setStrokeStyle(2, 0xff4d6d, 0.85);
        const title = this.add.text(400, 255, `${nickname.toUpperCase()} DISCONNECTED`, {
            fontFamily: RETRO_FONT, fontSize: 16, color: '#ff99ac',
        }).setOrigin(0.5);
        const hint = this.add.text(400, 315, 'PRESS ENTER / ESC TO RETURN', {
            fontFamily: RETRO_FONT, fontSize: 9, color: '#cbd5e1',
        }).setOrigin(0.5);
        this.disconnectOverlay = this.add.container(0, 0, [overlay, panel, title, hint]).setDepth(120);
        playSfx(this, 'wall_bounce');
    }

    private leaveRoomToMenu (): void
    {
        if (this.leaving) return;
        this.leaving = true;
        onlineClient.leaveRoom();
        this.scene.start('MainMenu');
    }

    shutdown (): void
    {
        this.guestInput?.destroy();
        this.unsubscribeMsg?.();
        this.unsubscribeMsg = null;
        this.countdownText?.destroy();
        this.countdownText = undefined;
        this.countdownBg?.destroy();
        this.countdownBg = undefined;
        this.disconnectOverlay?.destroy();
        this.disconnectOverlay = undefined;
        this.auraP1?.destroy();
        this.auraP2?.destroy();
        this.fxPlayer?.destroy();
        setTouchZoneInverted(1, false);
        setTouchZoneInverted(2, false);
        setAudioSuppressed(false);
        clearOrientationCallbacks();
        hideTouchControls();
        hideNavigationControls();
    }
}
