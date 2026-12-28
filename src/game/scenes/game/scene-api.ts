import type { TezukaZoneManager } from '../../logic/tezuka-zone';
import type { IceAbilitiesManager } from '../../logic/ice-abilities';
import type { RandomWhitePaddleManager, WhitePaddleAbility } from '../../logic/random-white-paddle';
import type { YellowAbilitiesManager } from '../../logic/yellow-abilities';
import type { RedAbilitiesManager } from '../../logic/red-abilities';
import type { PurpleAbilitiesManager } from '../../logic/purple-abilities';
import type { BrownAbilitiesManager } from '../../logic/brown-abilities';
import type { GrayAbilitiesManager } from '../../logic/gray-abilities';
import type { BlackAbilitiesManager } from '../../logic/black-abilities';
import type { DarkGreenAbilitiesManager } from '../../logic/dark-green-abilities';
import type { BlueAbilitiesManager } from '../../logic/blue-abilities';
import type { EntakuShotManager } from '../../logic/entaku-shot';
import type { EntakuController } from './entaku-controller';
import type { PaddleKiAura } from '../../effects/paddle-aura';
import type { TezukaCycloneEffect } from '../../effects/tezuka-cyclone';
import type { WorldOfIceEffect } from '../../effects/world-of-ice';
import type { TannhauserServeEffect } from '../../effects/tannhauser-serve';
import type { SpinServeEffect } from '../../effects/spin-serve';
import type { SynchroCloneEffect } from '../../effects/synchro-clone';
import type { BallTrail } from '../../effects/ball-trail';
import type { HudElements } from '../../ui/hud';
import type { PauseMenu } from '../../ui/pause-menu';
import type { GameFxEvent } from '../../../../shared/online-protocol';
import type { GameMode, MatchType, PaddleSkin } from '../../types';
import type { PaddleAI } from '../../ai/PaddleAI';
import type { createPlayerControls } from '../../ui/player-controls';
import type { YellowController } from './yellow-controller';
import type { RedController } from './red-controller';
import type { PurpleController } from './purple-controller';
import type { BrownController } from './brown-controller';
import type { GrayController } from './gray-controller';
import type { RaiController } from './rai-controller';
import type { KaFireEffect } from '../../effects/ka-fire';
import type { FuWindEffect } from '../../effects/fu-wind';
import type { HadoukyuAuraEffect } from '../../effects/hadoukyu-aura';
import type { ZeroShikiController } from '../../effects/zero-shiki';
import type { DarkGreenController } from './dark-green-controller';
import type { BlueController } from './blue-controller';

/**
 * Superficie mínima de la escena `Game` que consumen los controladores extraídos.
 * Game.ts conserva todo el estado; cada controlador recibe la escena viva y
 * accede únicamente a estos miembros, sin duplicar datos ni crear escenas nuevas.
 */
export interface GameScene extends Phaser.Scene
{
    mode: GameMode;
    matchType: MatchType;
    paddleSkinP1: PaddleSkin;
    paddleSkinP2: PaddleSkin;
    tezukaPlayer: 1 | 2 | null;
    icePlayer: 1 | 2 | null;
    paddleHitFlashP1: number;
    paddleHitFlashP2: number;
    currentP2Speed: number;

    leftPaddle: Phaser.Physics.Arcade.Image;
    rightPaddle: Phaser.Physics.Arcade.Image;
    ball: Phaser.Physics.Arcade.Image;
    keys: ReturnType<typeof createPlayerControls>;
    touchInput: { p1: { up: boolean; down: boolean }; p2: { up: boolean; down: boolean } };
    cpuAI?: PaddleAI;

    tezukaZone: TezukaZoneManager;
    tezukaCyclone: TezukaCycloneEffect;
    paddleKiAuraP1: PaddleKiAura;
    paddleKiAuraP2: PaddleKiAura;
    suctionInside: boolean;

    iceAbilities: IceAbilitiesManager;
    worldOfIce: WorldOfIceEffect;
    tannhauserServe: TannhauserServeEffect;

    yellowAbilities: YellowAbilitiesManager;
    spinServe: SpinServeEffect;
    synchroClone: SynchroCloneEffect;
    yellow: YellowController;

    redAbilities: RedAbilitiesManager;
    red: RedController;

    purpleAbilities: PurpleAbilitiesManager;
    brownAbilities: BrownAbilitiesManager;
    grayAbilities: GrayAbilitiesManager;
    blackAbilities: BlackAbilitiesManager;
    darkGreenAbilities: DarkGreenAbilitiesManager;
    blueAbilities: BlueAbilitiesManager;
    entakuAbilities: EntakuShotManager;
    entaku: EntakuController;
    purple: PurpleController;
    brown: BrownController;
    gray: GrayController;
    rai: RaiController;
    kaFire: KaFireEffect;
    fuWind: FuWindEffect;
    hadoukyuAura: HadoukyuAuraEffect;
    zeroShiki: ZeroShikiController;
    darkGreen: DarkGreenController;
    blue: BlueController;

    randomWhiteManager: RandomWhitePaddleManager;
    whiteHasHit: boolean;
    whitePendingAbility: WhitePaddleAbility | null;

    // Estado de habilidades rosa
    getPinkWonderCastleActive(): boolean;
    setPinkWonderCastleActive(v: boolean): void;
    getPinkIronPoleStrikeActive(): boolean;
    setPinkIronPoleStrikeActive(v: boolean): void;
    getPinkTemporalDifferenceHellActive(): boolean;
    setPinkTemporalDifferenceHellActive(v: boolean): void;
    isPinkWonderCastleBoostActive(): boolean;
    getHadoukyuPaddleSpeedMultiplier(player: 1 | 2): number;
    hasImprintedBallEffect(): boolean;
    cancelImprintedBallEffects(): void;

    hud: HudElements;
    pauseMenu: PauseMenu;
    ballTrail: BallTrail;
    sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

    player1Score: number;
    player2Score: number;
    elapsedMs: number;
    bounceCount: number;
    speedLevel: number;
    currentBallSpeed: number;
    lastTimerLabel: string;

    isGameOver: boolean;
    isSuddenDeath: boolean;
    isServing: boolean;
    serveInFlight: boolean;
    isPaused: boolean;
    isCountdown: boolean;
    countdownMode: 'serve' | 'resume';
    countdownStart: number;
    nextServeDirection: 1 | -1;
    lastServeDirection: 1 | -1 | null;

    countdownText?: Phaser.GameObjects.Text;
    countdownBg?: Phaser.GameObjects.Rectangle;

    pauseGame(): void;
    resumeGame(): void;
    resetPaddles(): void;
    applyWhitePaddleAbility(ability: WhitePaddleAbility): void;
    updatePaddleVisuals(delta?: number): void;
    startCountdown(direction?: 1 | -1): void;
    startResumeCountdown(): void;
    resumeServeCountdown(): void;
    cancelCountdownOverlay(): void;
    hasPendingServeDelay(): boolean;
    startPendingServeCountdown(): void;
    getRemoteInput(): { up: boolean; down: boolean; y?: number; receivedAt: number };
    clearRemoteInputY(): void;
    emitOnlineFx(event: GameFxEvent): void;
    applyOnlinePauseState(paused: boolean, byNickname: string): void;
    leaveOnlineRoom(): void;
    finishGame(): void;
    scorePoint(scorer: 1 | 2): void;
}
