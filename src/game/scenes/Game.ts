import { Math as PhaserMath, Scene } from 'phaser';
import { PaddleAI } from '../ai/PaddleAI';
import { TezukaZoneManager } from '../logic/tezuka-zone';
import { IceAbilitiesManager } from '../logic/ice-abilities';
import { YellowAbilitiesManager } from '../logic/yellow-abilities';
import { RedAbilitiesManager } from '../logic/red-abilities';
import { PurpleAbilitiesManager } from '../logic/purple-abilities';
import { BrownAbilitiesManager } from '../logic/brown-abilities';
import { GrayAbilitiesManager } from '../logic/gray-abilities';
import { BlackAbilitiesManager } from '../logic/black-abilities';
import { DarkGreenAbilitiesManager } from '../logic/dark-green-abilities';
import { BlueAbilitiesManager } from '../logic/blue-abilities';
import { EntakuShotManager } from '../logic/entaku-shot';
import { EntakuController } from '../scenes/game/entaku-controller';
import { TezukaCycloneEffect } from '../effects/tezuka-cyclone';
import { PaddleKiAura } from '../effects/paddle-aura';
import { WorldOfIceEffect } from '../effects/world-of-ice';
import { TannhauserServeEffect } from '../effects/tannhauser-serve';
import { SpinServeEffect } from '../effects/spin-serve';
import { SynchroCloneEffect } from '../effects/synchro-clone';
import { BallTrail } from '../effects/ball-trail';
import { RandomWhitePaddleManager, type WhitePaddleAbility } from '../logic/random-white-paddle';
import { playMusic, setAudioSuppressed } from '../audio/sound';
import {
    AI_CONFIG,
    BALL_BASE_SPEED,
    COLORS,
    DIFFICULTIES,
    GAME_HEIGHT,
    GAME_WIDTH,
    RETRO_FONT
} from '../config/gameplay';
import type { CpuPaddleChoice, Difficulty, GameMode, GameResult, GameSettings, MatchType, PaddleSkin } from '../types';
import { bindFullscreenKey, createGameTextures, drawNeonGrid } from '../ui/neon';
import { createHud, type HudElements } from '../ui/hud';
import { createPauseMenu, type PauseMenu } from '../ui/pause-menu';
import { createPlayerControls, updatePlayerPaddle } from '../ui/player-controls';
import { bindCollisions, createCourtObjects, type CourtObjects } from '../logic/court';
import { initParticlesSafely } from '../particles';
import {
    initOrientationLock,
    initTouchControls,
    initPauseButton,
    showTouchControls,
    hideTouchControls,
    hideNavigationControls,
    clearOrientationCallbacks,
} from '../ui/touch-controls';
import type { GameScene } from './game/scene-api';
import { PauseController } from './game/pause-controller';
import { AbilityController } from './game/ability-controller';
import { IceController } from './game/ice-controller';
import { TezukaController } from './game/tezuka-controller';
import { BallPhysics } from './game/ball-physics';
import { MatchController } from './game/match-controller';
import { InputController } from './game/input-controller';
import { YellowController } from './game/yellow-controller';
import { RedController } from './game/red-controller';
import { PurpleController } from './game/purple-controller';
import { BrownController } from './game/brown-controller';
import { GrayController } from './game/gray-controller';
import { RaiController } from './game/rai-controller';
import { KaFireEffect } from '../effects/ka-fire';
import { FuWindEffect } from '../effects/fu-wind';
import { HadoukyuAuraEffect } from '../effects/hadoukyu-aura';
import { ZeroShikiController } from '../effects/zero-shiki';
import { DarkGreenController } from './game/dark-green-controller';
import { BlueController } from './game/blue-controller';
import { HostBridge } from '../online/host-bridge';
import { onlineClient } from '../online/client';
import type { GameFxEvent, OnlineGameResult } from '../../../shared/online-protocol';

export class Game extends Scene
{
    private mode: GameMode = 'local';
    private matchType: MatchType = 'classic';
    private hostNickname = 'P1';
    private guestNickname = 'P2';
    private roomCode?: string;
    private hostBridge?: HostBridge;
    private onlineDisconnected = false;
    private disconnectOverlay?: Phaser.GameObjects.Container;
    private paddleSkinP1: PaddleSkin = 'white';
    private paddleSkinP2: PaddleSkin = 'cyan';
    private tezukaPlayer: 1 | 2 | null = null;
    private icePlayer: 1 | 2 | null = null;
    protected paddleHitFlashP1 = 0;
    protected paddleHitFlashP2 = 0;
    protected currentP2Speed = 500;
    private difficulty: Difficulty = 'medium';

    // Estado de habilidades de la paleta rosa (activadas cuando skin es pink)
    private pinkWonderCastleActive = false;
    private pinkIronPoleStrikeActive = false;
    private pinkTemporalDifferenceHellActive = false;

    // Getters/setters pÃºblicos para que los controladores accedan al estado rosa
    public getPinkWonderCastleActive (): boolean { return this.pinkWonderCastleActive; }
    public setPinkWonderCastleActive (v: boolean): void { this.pinkWonderCastleActive = v; }
    public getPinkIronPoleStrikeActive (): boolean { return this.pinkIronPoleStrikeActive; }
    public setPinkIronPoleStrikeActive (v: boolean): void { this.pinkIronPoleStrikeActive = v; }
    public getPinkTemporalDifferenceHellActive (): boolean { return this.pinkTemporalDifferenceHellActive; }
    public setPinkTemporalDifferenceHellActive (v: boolean): void { this.pinkTemporalDifferenceHellActive = v; }
    public isPinkWonderCastleBoostActive (): boolean
    {
        const pinkActive = this.paddleSkinP1 === 'pink' || this.paddleSkinP2 === 'pink';
        return pinkActive && this.pinkWonderCastleActive && !this.ballPhysics.isOpponentWallBounceActive();
    }

    public getHadoukyuPaddleSpeedMultiplier (player: 1 | 2): number
    {
        return this.ballPhysics.getHadoukyuPaddleSpeedMultiplier(player);
    }

    public hasImprintedBallEffect (): boolean
    {
        return this.ballPhysics.hasImprintedBallEffect();
    }

    public cancelImprintedBallEffects (): void
    {
        this.ballPhysics.cancelImprintedBallEffects();
    }

    private court!: CourtObjects;
    private leftPaddle!: Phaser.Physics.Arcade.Image;
    private rightPaddle!: Phaser.Physics.Arcade.Image;
    private ball!: Phaser.Physics.Arcade.Image;
    private cpuAI?: PaddleAI;
    protected keys!: ReturnType<typeof createPlayerControls>;
    private tezukaZone!: TezukaZoneManager;
    private paddleKiAuraP1!: PaddleKiAura;
    private paddleKiAuraP2!: PaddleKiAura;
    protected randomWhiteManager!: RandomWhitePaddleManager;
    /** Â¿La paleta blanca ya golpeÃ³ la pelota en el punto actual? */
    protected whiteHasHit = false;
    /** Tezuka seleccionada antes del primer golpe: se activa al golpear. */
    protected whitePendingAbility: WhitePaddleAbility | null = null;
    private tezukaCyclone!: TezukaCycloneEffect;
    protected suctionInside = false;

    private iceAbilities!: IceAbilitiesManager;
    private worldOfIce!: WorldOfIceEffect;
    private tannhauserServe!: TannhauserServeEffect;

    public yellowAbilities!: YellowAbilitiesManager;
    public redAbilities!: RedAbilitiesManager;
    public purpleAbilities!: PurpleAbilitiesManager;
    public brownAbilities!: BrownAbilitiesManager;
    public grayAbilities!: GrayAbilitiesManager;
    public blackAbilities!: BlackAbilitiesManager;
    public darkGreenAbilities!: DarkGreenAbilitiesManager;
    public blueAbilities!: BlueAbilitiesManager;
    public entakuAbilities!: EntakuShotManager;
    public entaku!: EntakuController;
    public spinServe!: SpinServeEffect;
    public synchroClone!: SynchroCloneEffect;
    private yellow!: YellowController;
    public red!: RedController;
    public purple!: PurpleController;
    public brown!: BrownController;
    public gray!: GrayController;
    public rai!: RaiController;
    public kaFire!: KaFireEffect;
    public fuWind!: FuWindEffect;
    public hadoukyuAura!: HadoukyuAuraEffect;
    public zeroShiki!: ZeroShikiController;
    public darkGreen!: DarkGreenController;
    public blue!: BlueController;

    private hud!: HudElements;

    private player1Score = 0;
    private player2Score = 0;
    protected elapsedMs = 0;
    protected bounceCount = 0;
    protected speedLevel = 0;
    protected currentBallSpeed = BALL_BASE_SPEED;
    protected lastTimerLabel = '';

    private isGameOver = false;
    private isSuddenDeath = false;
    private isServing = false;
    protected serveInFlight = false;
    private isPaused = false;
    private isCountdown = false;
    protected countdownMode: 'serve' | 'resume' = 'serve';
    protected countdownStart = 0;
    protected nextServeDirection: 1 | -1 = 1;
    protected lastServeDirection: 1 | -1 | null = null; // QuiÃ©n sirviÃ³ el punto anterior
    private currentSettings!: GameSettings;
    protected touchInput = {
        p1: { up: false, down: false },
        p2: { up: false, down: false },
    };
    protected pauseMenu!: PauseMenu;

    // â”€â”€ MÃ©todos pÃºblicos expuestos para la capa tÃ¡ctil (touch-controls.ts) â”€â”€
    public pauseGame (): void { this.pause.pauseGame(); }
    public resumeGame (): void { this.pause.resumeGame(); }

    public setTouchInput (player: 1 | 2, up: boolean, down: boolean): void
    {
        if (player === 1) {
            this.touchInput.p1.up = up;
            this.touchInput.p1.down = down;
        } else {
            this.touchInput.p2.up = up;
            this.touchInput.p2.down = down;
        }
    }

    // --- PartÃ­culas y rastro de bola (opcionales, degradaciÃ³n elegante) ---
    private ballTrail!: BallTrail;
    protected sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

    // --- Countdown en el centro ---
    protected countdownText?: Phaser.GameObjects.Text;
    protected countdownBg?: Phaser.GameObjects.Rectangle;

    // â”€â”€ Controladores extraÃ­dos: comparten la escena viva, no duplican estado â”€â”€
    private pause!: PauseController;
    private abilities!: AbilityController;
    private ice!: IceController;
    private tezuka!: TezukaController;
    private ballPhysics!: BallPhysics;
    private match!: MatchController;
    private inputController!: InputController;

    /** Vista tipada de esta escena para los controladores (~/game). */
    private get api (): GameScene { return this as unknown as GameScene; }

    constructor () { super('Game'); }

    init (data: Partial<GameSettings> = {}): void
    {
        this.mode = data.mode === 'cpu' ? 'cpu' : (data.mode === 'online' ? 'online' : 'local');
        this.matchType = data.matchType ?? 'classic';
        this.hostNickname = data.hostNickname ?? 'P1';
        this.guestNickname = data.guestNickname ?? 'P2';
        this.roomCode = data.roomCode;
        this.onlineDisconnected = false;
        const abilityMode: 'local' | 'cpu' = this.mode === 'cpu' ? 'cpu' : 'local';

        if (this.mode === 'cpu')
        {
            this.paddleSkinP1 = 'white';
            this.paddleSkinP2 = 'white';
            this.tezukaPlayer = null;
            this.icePlayer = null;
        }
        else
        {
            this.paddleSkinP1 = data.paddleSkinP1 ?? data.paddleSkin ?? 'white';
            this.paddleSkinP2 = data.paddleSkinP2 ?? (this.paddleSkinP1 === 'green' ? 'cyan' : 'green');
            this.tezukaPlayer = this.paddleSkinP1 === 'green' ? 1 : (this.paddleSkinP2 === 'green' ? 2 : null);
            this.icePlayer = this.paddleSkinP1 === 'cyan' ? 1 : (this.paddleSkinP2 === 'cyan' ? 2 : null);
        }

        this.randomWhiteManager = new RandomWhitePaddleManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );

        this.redAbilities = new RedAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.purpleAbilities = new PurpleAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.brownAbilities = new BrownAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.grayAbilities = new GrayAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.blackAbilities = new BlackAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.darkGreenAbilities = new DarkGreenAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.blueAbilities = new BlueAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.entakuAbilities = new EntakuShotManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );
        this.yellowAbilities = new YellowAbilitiesManager(
            abilityMode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );

        this.difficulty = data.difficulty && DIFFICULTIES.includes(data.difficulty)
            ? data.difficulty
            : 'medium';

        this.currentSettings = {
            mode: this.mode,
            matchType: this.matchType,
            paddleSkinP1: this.paddleSkinP1,
            paddleSkinP2: this.paddleSkinP2,
            difficulty: this.mode === 'cpu' ? this.difficulty : undefined,
            onlineRole: this.mode === 'online' ? 'host' : undefined,
            hostNickname: this.mode === 'online' ? this.hostNickname : undefined,
            guestNickname: this.mode === 'online' ? this.guestNickname : undefined,
            roomCode: this.mode === 'online' ? this.roomCode : undefined,
        };

        this.player1Score = 0;
        this.player2Score = 0;
        this.elapsedMs = 0;
        this.bounceCount = 0;
        this.speedLevel = 0;
        this.currentBallSpeed = BALL_BASE_SPEED;
        this.lastTimerLabel = '';
        this.isGameOver = false;
        this.isSuddenDeath = false;
        this.isServing = false;
        this.serveInFlight = false;
        this.isPaused = false;
        this.isCountdown = false;
        this.countdownMode = 'serve';
        this.cpuAI = undefined;
        this.raiHeldP1 = { up: false, down: false };
        this.raiHeldP2 = { up: false, down: false };
        this.raiComboFiredP1 = false;
        this.raiComboFiredP2 = false;

        // Inicializar estado de habilidades rosa
        const hasPink = this.paddleSkinP1 === 'pink' || this.paddleSkinP2 === 'pink';
        this.pinkWonderCastleActive = hasPink;
        this.pinkIronPoleStrikeActive = hasPink;
        this.pinkTemporalDifferenceHellActive = hasPink;
    }

    create (): void
    {
        if ((this.mode as GameMode) === 'online')
        {
            this.scene.start('OnlineGuestGame', this.currentSettings);
            return;
        }
        console.log('[Game] create inicio');
        this.cameras.main.setBackgroundColor(COLORS.background);
        this.cameras.main.fadeIn(200, 0, 0, 0);
        this.physics.world.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);

        drawNeonGrid(this);
        createGameTextures(this);

        // --- PartÃ­culas y rastro (envuelto en try/catch para no romper el juego) ---
        this.ballTrail = new BallTrail(this, 5, 5);
        try
        {
            const particles = initParticlesSafely(this);
            this.sparkEmitter = particles.spark;
        }
        catch (e)
        {
            console.warn('[Game] error inicializando partÃ­culas:', e);
            this.sparkEmitter = undefined;
        }

        this.court = createCourtObjects(this);
        this.leftPaddle = this.court.leftPaddle;
        this.rightPaddle = this.court.rightPaddle;
        this.ball = this.court.ball;

        this.paddleKiAuraP1 = new PaddleKiAura(this, this.paddleSkinP1);
        this.paddleKiAuraP2 = new PaddleKiAura(this, this.paddleSkinP2);

        this.tezukaCyclone = new TezukaCycloneEffect(this);

        this.hud = createHud(
            this,
            this.mode,
            this.difficulty,
            this.matchType,
            this.mode === 'online' ? { p1: this.hostNickname, p2: this.guestNickname } : undefined
        );
        this.keys = createPlayerControls(this);
        this.tezukaZone = new TezukaZoneManager();
        this.iceAbilities = new IceAbilitiesManager();
        this.worldOfIce = new WorldOfIceEffect(this);
        this.tannhauserServe = new TannhauserServeEffect(this);
        this.spinServe = new SpinServeEffect(this);
        this.synchroClone = new SynchroCloneEffect(this);

        // â”€â”€ Controladores de la lÃ³gica (misma escena, mismo orden de actualizaciÃ³n) â”€â”€
        this.pause = new PauseController(this.api);
        this.abilities = new AbilityController(this.api);
        this.ice = new IceController(this.api);
        this.tezuka = new TezukaController(this.api);
        this.yellow = new YellowController(this.api);
        this.red = new RedController(this.api);
        this.purple = new PurpleController(this.api);
        this.brown = new BrownController(this.api);
        this.gray = new GrayController(this.api);
        this.rai = new RaiController(this.api);
        this.kaFire = new KaFireEffect(this);
        this.fuWind = new FuWindEffect(this);
        this.hadoukyuAura = new HadoukyuAuraEffect(this);
        this.zeroShiki = new ZeroShikiController(this.api);
        this.darkGreen = new DarkGreenController(this.api);
        this.blue = new BlueController(this.api);
        this.entaku = new EntakuController(this.api);
        this.ballPhysics = new BallPhysics(this.api, this.abilities);
        this.match = new MatchController(this.api, this.ballPhysics, this.abilities, this.tezuka);
        this.inputController = new InputController(this.api);

        // Habilitar segÃºn los colores elegidos
        this.tezukaZone.setEnabled(1, this.tezukaPlayer === 1);
        this.tezukaZone.setEnabled(2, this.tezukaPlayer === 2);
        this.iceAbilities.setEnabled(this.icePlayer !== null);

        // Hook de depuraciÃ³n solo en desarrollo
        if (import.meta.env.DEV)
        {
            (window as any).__PONG_DEBUG__ = this;
        }

        setAudioSuppressed(false);
        playMusic(this, 'gameplay_theme');

        this.pauseMenu = createPauseMenu(this, {
            onContinue: () => {
                this.resumeGame();
            },
            onRestart: () => {
                if (this.mode === 'online') this.leaveOnlineRoom();
                else this.restartGame();
            },
            onMenu: () => {
                this.goToMenu();
            }
        });
        if (this.mode === 'online')
        {
            this.pauseMenu.setOnlineMode(true);
            this.hostBridge = new HostBridge(
                this.api,
                () => this.triggerRaiTeleport(2),
                (paused, byNickname) => this.applyOnlinePauseState(paused, byNickname),
                (nickname) => this.showOnlineDisconnected(nickname)
            );
            this.hostBridge.flushNow();
        }

        bindCollisions(this, this.ball, this.leftPaddle, this.rightPaddle,
            () => this.handlePaddleHit(this.leftPaddle, 1),
            () => this.handlePaddleHit(this.rightPaddle, -1)
        );

        // ColisiÃ³n bolaâ€“clon de Synchro (solo intercepta hacia la paleta dueÃ±a).
        this.yellow.bindBall(this.ball, (impactY?: number) => this.ballPhysics.handleSynchroHit(impactY));

        if (this.mode === 'cpu')
        {
            this.cpuAI = new PaddleAI(this.rightPaddle, AI_CONFIG[this.difficulty]);

            // Easter egg: En modo 1 Player las teclas N, K, O, R y M permiten activar/alternar
            // silenciosamente Tezuka Zone, Hielo, paleta amarilla, paleta blanca aleatoria
            // o paleta rosa (sin textos visibles en el HUD)
            this.input.keyboard!.addKey('N').on('down', () => this.toggleEasterEggTezuka());
            this.input.keyboard!.addKey('K').on('down', () => this.toggleEasterEggIce());
            this.input.keyboard!.addKey('O').on('down', () => this.toggleEasterEggYellow());
            this.input.keyboard!.addKey('R').on('down', () => this.toggleEasterEggWhite());
            this.input.keyboard!.addKey('M').on('down', () => this.toggleEasterEggPink());
            this.input.keyboard!.addKey('H').on('down', () => this.toggleEasterEggPurple());
            this.input.keyboard!.addKey('I').on('down', () => this.toggleEasterEggOrange());
            this.input.keyboard!.addKey('B').on('down', () => this.toggleEasterEggRed());
            this.input.keyboard!.addKey('C').on('down', () => this.toggleEasterEggBrown());
            this.input.keyboard!.addKey('J').on('down', () => this.toggleEasterEggGray());
            this.input.keyboard!.addKey('U').on('down', () => this.toggleEasterEggGold());
            this.input.keyboard!.addKey('G').on('down', () => this.toggleEasterEggBlack());
            this.input.keyboard!.addKey('T').on('down', () => this.toggleEasterEggDarkGreen());
            this.input.keyboard!.addKey('Y').on('down', () => this.toggleEasterEggBlue());
        }

        // Rai: presionar simultáneamente arriba + abajo (W+S o UP+DOWN) para teletransportar
        // la paleta negra o blanca (funciona en modo 1 Player y 2 Jugadores).
        this.input.keyboard!.on('keydown-W', () => this.onRaiKeyState(1, -1, true));
        this.input.keyboard!.on('keyup-W', () => this.onRaiKeyState(1, -1, false));
        this.input.keyboard!.on('keydown-S', () => this.onRaiKeyState(1, 1, true));
        this.input.keyboard!.on('keyup-S', () => this.onRaiKeyState(1, 1, false));
        this.input.keyboard!.on('keydown-UP', () => this.onRaiKeyState(2, -1, true));
        this.input.keyboard!.on('keyup-UP', () => this.onRaiKeyState(2, -1, false));
        this.input.keyboard!.on('keydown-DOWN', () => this.onRaiKeyState(2, 1, true));
        this.input.keyboard!.on('keyup-DOWN', () => this.onRaiKeyState(2, 1, false));

        bindFullscreenKey(this, () => this.onFullscreenTriggered());

        this.time.paused = false;
        this.tweens.resumeAll();

        this.input.keyboard!.addKey('P').on('down', () => this.togglePause());
        this.input.keyboard!.addKey('ESC').on('down', () => this.togglePause());

        // NavegaciÃ³n del menÃº de pausa (solo teclado)
        this.input.keyboard!.on('keydown-UP', (event: KeyboardEvent) => this.movePauseSelection(-1, event));
        this.input.keyboard!.on('keydown-W', (event: KeyboardEvent) => this.movePauseSelection(-1, event));
        this.input.keyboard!.on('keydown-DOWN', (event: KeyboardEvent) => this.movePauseSelection(1, event));
        this.input.keyboard!.on('keydown-S', (event: KeyboardEvent) => this.movePauseSelection(1, event));
        this.input.keyboard!.on('keydown-ENTER', (event: KeyboardEvent) => this.confirmPauseSelection(event));
        this.input.keyboard!.on('keydown-SPACE', (event: KeyboardEvent) => this.confirmPauseSelection(event));

        this.resetPaddles();
        this.startCountdown(PhaserMath.Between(0, 1) === 0 ? -1 : 1);

        // Inicializar controles tÃ¡ctiles (solo dispositivos tÃ¡ctiles)
        const touchCb = {
            onPause: () => this.pauseGame(),
            onResume: () => {
                if (this.mode !== 'online') this.resumeGame();
            },
            onTouchInput: (player: 1 | 2, up: boolean, down: boolean) => {
                this.setTouchInput(player, up, down);
            },
            rightZoneMode: (this.mode === 'cpu' ? 'paddle-selector' : (this.mode === 'online' ? 'hidden' : 'player2')) as 'paddle-selector' | 'player2' | 'hidden',
            initialCpuPaddle: this.abilities.getCurrentCpuPaddle(),
            onPaddleCycle: (dir: -1 | 1) => {
                this.cycleCpuPaddle(dir);
            },
            onRaiTap: (player: 1 | 2, _dir: -1 | 1) => {
                this.triggerRaiTeleport(player);
            },
            onFullscreenToggle: () => this.onFullscreenTriggered(),
        };
        initOrientationLock(touchCb);
        initTouchControls(touchCb);
        initPauseButton(touchCb);

        // Asegurar que los controles de navegaciÃ³n estÃ©n ocultos y los de juego visibles
        hideNavigationControls();
        showTouchControls();

        // Registrar limpieza oficial de Phaser al salir/reiniciar la escena.
        this.events.once('shutdown', this.shutdown, this);

        console.log('[Game] create terminado');
    }

    /**
     * Limpieza al salir de la escena (menÃº, game over o reinicio):
     * desvincula callbacks globales, destruye controladores/efectos y oculta controles tÃ¡ctiles.
     */
    shutdown (): void
    {
        this.raiHeldP1 = { up: false, down: false };
        this.raiHeldP2 = { up: false, down: false };
        this.raiComboFiredP1 = false;
        this.raiComboFiredP2 = false;
        this.paddleKiAuraP1?.destroy();
        this.paddleKiAuraP2?.destroy();
        this.tezukaCyclone?.destroy();
        this.worldOfIce?.destroy();
        this.tannhauserServe?.destroy();
        this.yellow?.destroy();
        this.purple?.destroy();
        this.brown?.destroy();
        this.gray?.destroy();
        this.rai?.destroy();
        this.kaFire?.destroy();
        this.fuWind?.destroy();
        if (this.ball) this.hadoukyuAura?.destroy(this.ball);
        this.zeroShiki?.destroy();
        this.darkGreen?.destroy();
        this.blue?.destroy();
        this.entaku?.destroy();
        this.match?.clearServeDelayTimer();
        this.match?.cancelCountdownOverlay();
        this.hostBridge?.destroy();
        this.hostBridge = undefined;
        this.disconnectOverlay?.destroy();
        this.disconnectOverlay = undefined;
        this.time.paused = false;
        this.tweens?.resumeAll();
        this.physics?.world?.resume();
        clearOrientationCallbacks();
        hideTouchControls();
        hideNavigationControls();
    }

    update (_time: number, delta: number): void
    {
        if (this.onlineDisconnected)
        {
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        if (this.isGameOver || this.isPaused)
        {
            this.hostBridge?.update(delta);
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        if (this.isCountdown)
        {
            this.updateCountdown(_time);
            this.hostBridge?.update(delta);
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        this.updateClock(delta);

        if (this.isGameOver)
        {
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        this.inputController.updatePaddles(delta);

        // Update paddle visuals for Tezuka Zone feedback
        this.updatePaddleVisuals(delta);

        // â”€â”€ World of Ice y TannhÃ¤user Serve â”€â”€
        this.ice.updateEffects(delta);

        // â”€â”€ MarrÃ³n: Disappearing Serve y Hakugei â”€â”€
        this.brown.update(delta);

        // â”€â”€ Gris: bolas fantasma de "Eighth Consciousness" â”€â”€
        this.gray.update(delta);

        // ── Negro: Rai y efectos visuales de teletransporte ──
        this.rai.update(delta);
        const ballBody = this.ball.body as Phaser.Physics.Arcade.Body;
        this.kaFire.update(
            delta,
            this.blackAbilities.isKaShotActive() && this.ball.visible && !this.isServing && !this.isPaused && !this.isCountdown && !this.isGameOver,
            this.ball.x,
            this.ball.y,
            ballBody.velocity.x,
            ballBody.velocity.y
        );
        this.fuWind.update(delta, this.ball.x, this.ball.y);
        this.hadoukyuAura.update(
            delta,
            this.ball,
            ballBody.velocity.x,
            ballBody.velocity.y
        );

        // â”€â€” Verde oscuro: clones + Teni Muhō No Kiwami â”€â€”
        this.darkGreen.update(delta);

        // ── Azul: Semigod + Yips ──
        this.blue.update(delta);

        // â”€â”€ Entaku Shot: paleta entaku â”€â”€
        this.entaku.update(delta);

        // â”€â”€ Spin Serve y Synchro (paleta amarilla) â”€â”€
        this.yellow.updateEffects(delta);
        this.purple.updateHabu(delta);
        this.red.updateBloodshotVisual();

        // Apply Tezuka Zone after shot controllers so it pulls any special shot to center.
        if (!this.isGameOver)
        {
            this.updateTezukaEffects(delta);
        }

        // Zero Shiki (paleta verde esmeralda): mayor prioridad sobre la trayectoria.
        this.zeroShiki.update(delta);

        // Curva/paseo de las habilidades de la paleta rosa
        // (Iron Pole Strike, Tightrope Walking y Temporal Difference Hell)
        this.ballPhysics.updatePinkTrajectory(delta);

        this.ballPhysics.updateWalls();
        this.ballPhysics.checkForGoal();

        // --- Rastro de la bola (mismo sistema fluido que en el menÃº) ---
        this.ballTrail.update(this.ball.x, this.ball.y, this.ball.visible && !this.isServing);
        this.hostBridge?.update(delta);
    }

    // â”€â”€ Delegaciones delgadas: conservan la API de la escena para teclado,
    //    colisiones, controles tÃ¡ctiles y el objeto de depuraciÃ³n. â”€â”€

    private togglePause (): void { this.pause.togglePause(); }
    private movePauseSelection (direction: number, event?: KeyboardEvent): void { this.pause.movePauseSelection(direction, event); }
    private confirmPauseSelection (event?: KeyboardEvent): void { this.pause.confirmPauseSelection(event); }
    private handlePaddleHit (paddle: Phaser.Physics.Arcade.Image, direction: 1 | -1): void { this.ballPhysics.handlePaddleHit(paddle, direction); }
    private updatePaddleVisuals (delta: number = 16): void { this.tezuka.updatePaddleVisuals(delta); }
    private updateTezukaEffects (delta: number): void { this.tezuka.updateTezukaEffects(delta); }
    private resetPaddles (): void { this.ballPhysics.resetPaddles(); }
    public applyWhitePaddleAbility (ability: WhitePaddleAbility): void { this.abilities.applyWhitePaddleAbility(ability); }
    private onFullscreenTriggered (): void
    {
        if (this.isGameOver || this.isPaused || this.mode === 'online')
        {
            return;
        }

        this.match.startResumeCountdown();
    }

    public getRemoteInput (): { up: boolean; down: boolean; y?: number; receivedAt: number }
    {
        return this.hostBridge?.getRemoteInput() ?? { up: false, down: false, receivedAt: 0 };
    }

    public clearRemoteInputY (): void
    {
        this.hostBridge?.clearRemoteY();
    }

    public emitOnlineFx (event: GameFxEvent): void
    {
        this.hostBridge?.queueFx(event);
    }

    public applyOnlinePauseState (paused: boolean, byNickname: string): void
    {
        if (paused) this.pause.applyPauseLocal(`PAUSED BY ${byNickname.toUpperCase()}`);
        else this.pause.applyResumeLocal();
    }

    public leaveOnlineRoom (): void
    {
        onlineClient.leaveRoom();
        this.pause.hidePauseMenu();
        this.scene.start('MainMenu');
    }

    private showOnlineDisconnected (nickname: string): void
    {
        if (this.onlineDisconnected || this.isGameOver) return;
        this.onlineDisconnected = true;
        this.isPaused = true;
        this.physics.world.pause();
        this.time.paused = true;
        this.pauseMenu.hide();
        hideTouchControls();
        this.disconnectOverlay?.destroy();
        const overlay = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.78).setOrigin(0);
        const panel = this.add.rectangle(400, 300, 520, 220, 0x080b18, 0.94).setStrokeStyle(2, 0xff4d6d, 0.85);
        const title = this.add.text(400, 255, `${nickname.toUpperCase()} DISCONNECTED`, {
            fontFamily: RETRO_FONT, fontSize: 16, color: '#ff99ac',
        }).setOrigin(0.5);
        const hint = this.add.text(400, 315, 'PRESS ENTER / ESC TO RETURN', {
            fontFamily: RETRO_FONT, fontSize: 9, color: '#cbd5e1',
        }).setOrigin(0.5);
        this.disconnectOverlay = this.add.container(0, 0, [overlay, panel, title, hint]).setDepth(120);
        this.input.keyboard?.once('keydown-ENTER', () => this.leaveOnlineRoom());
        this.input.keyboard?.once('keydown-ESC', () => this.leaveOnlineRoom());
    }

    private startCountdown (direction: 1 | -1 = 1): void { this.match.startCountdown(direction); }
    public startResumeCountdown (): void { this.match.startResumeCountdown(); }
    public resumeServeCountdown (): void { this.match.resumeServeCountdown(); }
    public cancelCountdownOverlay (): void { this.match.cancelCountdownOverlay(); }
    public hasPendingServeDelay (): boolean { return this.match.hasPendingServeDelay(); }
    public startPendingServeCountdown (): void { this.match.startPendingServeCountdown(); }
    private toggleEasterEggTezuka (): void { this.abilities.toggleEasterEggTezuka(); }
    private toggleEasterEggIce (): void { this.abilities.toggleEasterEggIce(); }
    private toggleEasterEggYellow (): void { this.abilities.toggleEasterEggYellow(); }
    private toggleEasterEggWhite (): void { this.abilities.toggleEasterEggWhite(); }
    public toggleEasterEggPink (): void { this.abilities.toggleEasterEggPink(); }
    public toggleEasterEggPurple (): void { this.abilities.toggleEasterEggPurple(); }
    public toggleEasterEggOrange (): void { this.abilities.toggleEasterEggOrange(); }
    public toggleEasterEggRed (): void { this.abilities.toggleEasterEggRed(); }
    public toggleEasterEggBrown (): void { this.abilities.toggleEasterEggBrown(); }
    public toggleEasterEggGray (): void { this.abilities.toggleEasterEggGray(); }
    public toggleEasterEggGold (): void { this.abilities.toggleEasterEggGold(); }

    private raiHeldP1 = { up: false, down: false };
    private raiHeldP2 = { up: false, down: false };
    private raiComboFiredP1 = false;
    private raiComboFiredP2 = false;

    public toggleEasterEggBlack (): void { this.abilities.toggleEasterEggBlack(); }
    public toggleEasterEggDarkGreen (): void { this.abilities.toggleEasterEggDarkGreen(); }
    public toggleEasterEggBlue (): void { this.abilities.toggleEasterEggBlue(); }

    /** Rai: presionar simultáneamente arriba + abajo (W+S o UP+DOWN) para teletransportar. */
    private onRaiKeyState (playerHint: 1 | 2, dir: -1 | 1, isDown: boolean): void
    {
        const held = playerHint === 1 ? this.raiHeldP1 : this.raiHeldP2;
        if (dir === -1) held.up = isDown;
        else held.down = isDown;

        if (!isDown)
        {
            if (playerHint === 1) this.raiComboFiredP1 = false;
            else this.raiComboFiredP2 = false;
            return;
        }

        const alreadyFired = playerHint === 1 ? this.raiComboFiredP1 : this.raiComboFiredP2;
        if (held.up && held.down && !alreadyFired)
        {
            if (playerHint === 1) this.raiComboFiredP1 = true;
            else this.raiComboFiredP2 = true;
            const target: 1 | 2 = this.mode === 'online' ? 1 : playerHint;
            this.triggerRaiTeleport(target);
        }
    }

    /** Compatibilidad para llamadas externas de Rai. */
    public onRaiKey (_dir: -1 | 1, playerHint: 1 | 2): void
    {
        this.triggerRaiTeleport(playerHint);
    }

    /** Rai desde control táctil (la UI ya detectó el doble toque). */
    public triggerRaiTeleport (playerHint: 1 | 2): void
    {
        const s = this;
        if (s.isGameOver || s.isPaused || s.isCountdown) return;

        const player: 1 | 2 = (s.mode === 'cpu') ? 1 : playerHint;

        if (s.blackAbilities.isEnabled() && s.blackAbilities.isBlackPlayer(player))
        {
            if (s.blackAbilities.consumeRaiUse())
            {
                const paddle = player === 1 ? s.leftPaddle : s.rightPaddle;
                const fromY = paddle.y;
                s.rai.teleportRai((p) => s.blackAbilities.isBlackPlayer(p), player);
                s.emitOnlineFx({ type: 'rai_teleport', player, fromY, toY: paddle.y });
                s.blackAbilities.armRaiShot(s.time.now);
            }
            return;
        }

        if (s.randomWhiteManager?.isWhitePlayer(player) && s.randomWhiteManager.canUseRai())
        {
            if (s.randomWhiteManager.consumeRaiUse())
            {
                const paddle = player === 1 ? s.leftPaddle : s.rightPaddle;
                const fromY = paddle.y;
                this.abilities.suppressWhiteAbilityForRai();
                s.rai.teleportRai((p) => s.randomWhiteManager.isWhitePlayer(p), player);
                s.emitOnlineFx({ type: 'rai_teleport', player, fromY, toY: paddle.y });
                s.randomWhiteManager.armRaiShot();
                console.log(`[Rai] teletransporte paleta blanca (usos restantes: ${s.randomWhiteManager.getRaiUsesRemaining()})`);
            }
        }
    }

    public cycleCpuPaddle (direction: -1 | 1): CpuPaddleChoice { return this.abilities.cycleCpuPaddle(direction); }    private updateCountdown (time: number): void { this.match.updateCountdown(time); }
    private updateClock (delta: number): void { this.match.updateClock(delta); }
    public scorePoint (scorer: 1 | 2): void { this.match.scorePoint(scorer); }
    public serveBall (direction: 1 | -1): void { this.ballPhysics.serveBall(direction); }

    private restartGame (): void
    {
        this.pause.hidePauseMenu();
        this.scene.start('Game', this.currentSettings);
    }

    private goToMenu (): void
    {
        if (this.mode === 'online') onlineClient.leaveRoom();
        this.pause.hidePauseMenu();
        this.scene.start('MainMenu');
    }

    public finishGame (): void
    {
        if (this.isGameOver)
        {
            return;
        }

        hideTouchControls();
        this.isGameOver = true;
        this.isServing = true;
        this.suctionInside = false;
        this.iceAbilities.resetRound();
        this.worldOfIce.clear();
        this.tannhauserServe.clear();
        this.yellow.clearEffects();
        this.red.clearBloodshotVisual();
        this.gray.clearEffects();
        this.rai.clearEffects();
        this.kaFire.clearEffects();
        this.fuWind.clear();
        this.hadoukyuAura.end(this.ball);
        this.zeroShiki.clear();
        this.darkGreen.clearClones();
        this.blue.clearEffects();
        this.entaku.clearEffects();
        this.paddleKiAuraP1?.clear();
        this.paddleKiAuraP2?.clear();
        this.tezukaCyclone?.clear();
        this.ballPhysics.stopBall();
        this.ballTrail?.update(this.ball.x, this.ball.y, false);
        this.cpuAI?.stop();
        updatePlayerPaddle(this.leftPaddle, false, false);
        updatePlayerPaddle(this.rightPaddle, false, false);

        const winner: 1 | 2 = this.player1Score >= this.player2Score ? 1 : 2;
        const result: GameResult = {
            mode: this.mode,
            matchType: this.matchType,
            paddleSkinP1: this.paddleSkinP1,
            paddleSkinP2: this.paddleSkinP2,
            difficulty: this.mode === 'cpu' ? this.difficulty : undefined,
            onlineRole: this.mode === 'online' ? 'host' : undefined,
            hostNickname: this.mode === 'online' ? this.hostNickname : undefined,
            guestNickname: this.mode === 'online' ? this.guestNickname : undefined,
            roomCode: this.mode === 'online' ? this.roomCode : undefined,
            player1Score: this.player1Score,
            player2Score: this.player2Score,
            winner,
            suddenDeath: this.isSuddenDeath
        };

        if (this.mode === 'online' && this.roomCode)
        {
            const onlineResult: Omit<OnlineGameResult, 'onlineRole'> = {
                mode: 'online',
                matchType: this.matchType,
                paddleSkinP1: this.paddleSkinP1,
                paddleSkinP2: this.paddleSkinP2,
                hostNickname: this.hostNickname,
                guestNickname: this.guestNickname,
                roomCode: this.roomCode,
                player1Score: this.player1Score,
                player2Score: this.player2Score,
                winner,
                suddenDeath: this.isSuddenDeath,
            };
            this.hostBridge?.flushNow();
            onlineClient.sendGameOver(onlineResult);
        }

        this.hud.status.setText('GAME OVER');
        this.hud.status.setFontFamily(RETRO_FONT);
        this.cameras.main.fadeOut(450, 0, 0, 0);

        this.time.delayedCall(480, () => {
            this.scene.start('GameOver', result);
        });
    }
}
