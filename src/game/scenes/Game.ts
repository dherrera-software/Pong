import { Math as PhaserMath, Scene } from 'phaser';
import { PaddleAI } from '../ai/PaddleAI';
import { TezukaZoneManager } from '../logic/tezuka-zone';
import { IceAbilitiesManager } from '../logic/ice-abilities';
import { YellowAbilitiesManager } from '../logic/yellow-abilities';
import { RedAbilitiesManager } from '../logic/red-abilities';
import { PurpleAbilitiesManager } from '../logic/purple-abilities';
import { TezukaCycloneEffect } from '../effects/tezuka-cyclone';
import { PaddleKiAura } from '../effects/paddle-aura';
import { WorldOfIceEffect } from '../effects/world-of-ice';
import { TannhauserServeEffect } from '../effects/tannhauser-serve';
import { SpinServeEffect } from '../effects/spin-serve';
import { SynchroCloneEffect } from '../effects/synchro-clone';
import { BallTrail } from '../effects/ball-trail';
import { RandomWhitePaddleManager, type WhitePaddleAbility } from '../logic/random-white-paddle';
import { playMusic } from '../audio/sound';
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

export class Game extends Scene
{
    private mode: GameMode = 'local';
    private matchType: MatchType = 'classic';
    private paddleSkinP1: PaddleSkin = 'white';
    private paddleSkinP2: PaddleSkin = 'cyan';
    private tezukaPlayer: 1 | 2 | null = null;
    private icePlayer: 1 | 2 | null = null;
    protected paddleHitFlashP1 = 0;
    protected paddleHitFlashP2 = 0;
    private difficulty: Difficulty = 'medium';

    // Estado de habilidades de la paleta rosa (activadas cuando skin es pink)
    private pinkWonderCastleActive = false;
    private pinkTightropeWalkingActive = false;
    private pinkTemporalDifferenceHellActive = false;

    // Getters/setters públicos para que los controladores accedan al estado rosa
    public getPinkWonderCastleActive (): boolean { return this.pinkWonderCastleActive; }
    public setPinkWonderCastleActive (v: boolean): void { this.pinkWonderCastleActive = v; }
    public getPinkTightropeWalkingActive (): boolean { return this.pinkTightropeWalkingActive; }
    public setPinkTightropeWalkingActive (v: boolean): void { this.pinkTightropeWalkingActive = v; }
    public getPinkTemporalDifferenceHellActive (): boolean { return this.pinkTemporalDifferenceHellActive; }
    public setPinkTemporalDifferenceHellActive (v: boolean): void { this.pinkTemporalDifferenceHellActive = v; }
    public isPinkWonderCastleBoostActive (): boolean
    {
        const pinkActive = this.paddleSkinP1 === 'pink' || this.paddleSkinP2 === 'pink';
        return pinkActive && this.pinkWonderCastleActive && !this.ballPhysics.isOpponentWallBounceActive();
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
    /** ¿La paleta blanca ya golpeó la pelota en el punto actual? */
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
    public spinServe!: SpinServeEffect;
    public synchroClone!: SynchroCloneEffect;
    private yellow!: YellowController;
    public red!: RedController;
    public purple!: PurpleController;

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
    protected countdownStart = 0;
    protected nextServeDirection: 1 | -1 = 1;
    protected lastServeDirection: 1 | -1 | null = null; // Quién sirvió el punto anterior
    private currentSettings!: GameSettings;
    protected touchInput = {
        p1: { up: false, down: false },
        p2: { up: false, down: false },
    };
    protected pauseMenu!: PauseMenu;

    // ── Métodos públicos expuestos para la capa táctil (touch-controls.ts) ──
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

    // --- Partículas y rastro de bola (opcionales, degradación elegante) ---
    private ballTrail!: BallTrail;
    protected sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

    // --- Countdown en el centro ---
    protected countdownText?: Phaser.GameObjects.Text;
    protected countdownBg?: Phaser.GameObjects.Rectangle;

    // ── Controladores extraídos: comparten la escena viva, no duplican estado ──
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
        this.mode = data.mode === 'cpu' ? 'cpu' : 'local';
        this.matchType = data.matchType ?? 'classic';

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
            this.mode,
            this.paddleSkinP1,
            this.paddleSkinP2
        );

        this.redAbilities = new RedAbilitiesManager();
        this.purpleAbilities = new PurpleAbilitiesManager();
        this.yellowAbilities = new YellowAbilitiesManager(
            this.mode,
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
            difficulty: this.mode === 'cpu' ? this.difficulty : undefined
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
        this.cpuAI = undefined;

        // Inicializar estado de habilidades rosa
        const hasPink = this.paddleSkinP1 === 'pink' || this.paddleSkinP2 === 'pink';
        this.pinkWonderCastleActive = hasPink;
        this.pinkTightropeWalkingActive = hasPink;
        this.pinkTemporalDifferenceHellActive = hasPink;
    }

    create (): void
    {
        console.log('[Game] create inicio');
        this.cameras.main.setBackgroundColor(COLORS.background);
        this.cameras.main.fadeIn(200, 0, 0, 0);
        this.physics.world.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);

        drawNeonGrid(this);
        createGameTextures(this);

        // --- Partículas y rastro (envuelto en try/catch para no romper el juego) ---
        this.ballTrail = new BallTrail(this, 5, 5);
        try
        {
            const particles = initParticlesSafely(this);
            this.sparkEmitter = particles.spark;
        }
        catch (e)
        {
            console.warn('[Game] error inicializando partículas:', e);
            this.sparkEmitter = undefined;
        }

        this.court = createCourtObjects(this);
        this.leftPaddle = this.court.leftPaddle;
        this.rightPaddle = this.court.rightPaddle;
        this.ball = this.court.ball;

        this.paddleKiAuraP1 = new PaddleKiAura(this, this.paddleSkinP1);
        this.paddleKiAuraP2 = new PaddleKiAura(this, this.paddleSkinP2);

        this.tezukaCyclone = new TezukaCycloneEffect(this);

        this.hud = createHud(this, this.mode, this.difficulty, this.matchType);
        this.keys = createPlayerControls(this);
        this.tezukaZone = new TezukaZoneManager();
        this.iceAbilities = new IceAbilitiesManager();
        this.worldOfIce = new WorldOfIceEffect(this);
        this.tannhauserServe = new TannhauserServeEffect(this);
        this.spinServe = new SpinServeEffect(this);
        this.synchroClone = new SynchroCloneEffect(this);

        // ── Controladores de la lógica (misma escena, mismo orden de actualización) ──
        this.pause = new PauseController(this.api);
        this.abilities = new AbilityController(this.api);
        this.ice = new IceController(this.api);
        this.tezuka = new TezukaController(this.api);
        this.yellow = new YellowController(this.api);
        this.red = new RedController(this.api);
        this.purple = new PurpleController(this.api);
        this.ballPhysics = new BallPhysics(this.api, this.abilities);
        this.match = new MatchController(this.api, this.ballPhysics, this.abilities, this.tezuka);
        this.inputController = new InputController(this.api);

        // Habilitar según los colores elegidos
        this.tezukaZone.setEnabled(1, this.tezukaPlayer === 1);
        this.tezukaZone.setEnabled(2, this.tezukaPlayer === 2);
        this.iceAbilities.setEnabled(this.icePlayer !== null);

        // Hook de depuración solo en desarrollo
        if (import.meta.env.DEV)
        {
            (window as any).__PONG_DEBUG__ = this;
        }

        playMusic(this, 'gameplay_theme');

        this.pauseMenu = createPauseMenu(this, {
            onContinue: () => {
                this.resumeGame();
            },
            onRestart: () => {
                this.restartGame();
            },
            onMenu: () => {
                this.goToMenu();
            }
        });

        bindCollisions(this, this.ball, this.leftPaddle, this.rightPaddle,
            () => this.handlePaddleHit(this.leftPaddle, 1),
            () => this.handlePaddleHit(this.rightPaddle, -1)
        );

        // Colisión bola–clon de Synchro (solo intercepta hacia la paleta dueña).
        this.yellow.bindBall(this.ball, () => this.ballPhysics.handleSynchroHit());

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
        }

        bindFullscreenKey(this);

        this.input.keyboard!.addKey('P').on('down', () => this.togglePause());
        this.input.keyboard!.addKey('ESC').on('down', () => this.togglePause());

        // Navegación del menú de pausa (solo teclado)
        this.input.keyboard!.on('keydown-UP', (event: KeyboardEvent) => this.movePauseSelection(-1, event));
        this.input.keyboard!.on('keydown-W', (event: KeyboardEvent) => this.movePauseSelection(-1, event));
        this.input.keyboard!.on('keydown-DOWN', (event: KeyboardEvent) => this.movePauseSelection(1, event));
        this.input.keyboard!.on('keydown-S', (event: KeyboardEvent) => this.movePauseSelection(1, event));
        this.input.keyboard!.on('keydown-ENTER', (event: KeyboardEvent) => this.confirmPauseSelection(event));
        this.input.keyboard!.on('keydown-SPACE', (event: KeyboardEvent) => this.confirmPauseSelection(event));

        this.resetPaddles();
        this.startCountdown(PhaserMath.Between(0, 1) === 0 ? -1 : 1);

        // Inicializar controles táctiles (solo dispositivos táctiles)
        const touchCb = {
            onPause: () => this.pauseGame(),
            onResume: () => this.resumeGame(),
            onTouchInput: (player: 1 | 2, up: boolean, down: boolean) => {
                this.setTouchInput(player, up, down);
            },
            rightZoneMode: (this.mode === 'cpu' ? 'paddle-selector' : 'player2') as 'paddle-selector' | 'player2',
            initialCpuPaddle: this.abilities.getCurrentCpuPaddle(),
            onPaddleCycle: (dir: -1 | 1) => {
                this.cycleCpuPaddle(dir);
            },
        };
        initOrientationLock(touchCb);
        initTouchControls(touchCb);
        initPauseButton(touchCb);

        // Asegurar que los controles de navegación estén ocultos y los de juego visibles
        hideNavigationControls();
        showTouchControls();

        console.log('[Game] create terminado');
    }

    /**
     * Limpieza al salir de la escena (menú, game over o reinicio):
     * desvincula callbacks globales y oculta los controles táctiles y de navegación.
     */
    shutdown (): void
    {
        clearOrientationCallbacks();
        hideTouchControls();
        hideNavigationControls();
    }

    update (_time: number, delta: number): void
    {
        if (this.isGameOver || this.isPaused)
        {
            this.ballTrail.update(this.ball.x, this.ball.y, false);
            return;
        }

        if (this.isCountdown)
        {
            this.updateCountdown(_time);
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

        // Apply Tezuka effects if active
        if (!this.isGameOver)
        {
            this.updateTezukaEffects(delta);
        }

        // ── World of Ice y Tannhäuser Serve ──
        this.ice.updateEffects(delta);

        // ── Spin Serve y Synchro (paleta amarilla) ──
        this.yellow.updateEffects(delta);
        this.purple.updateHabu(delta);
        this.red.updateBloodshotVisual();

        // Curva/paseo de las habilidades de la paleta rosa
        // (Tightrope Walking y Temporal Difference Hell)
        this.ballPhysics.updatePinkTrajectory(delta);

        this.ballPhysics.updateWalls();
        this.ballPhysics.checkForGoal();

        // --- Rastro de la bola (mismo sistema fluido que en el menú) ---
        this.ballTrail.update(this.ball.x, this.ball.y, this.ball.visible && !this.isServing);
    }

    // ── Delegaciones delgadas: conservan la API de la escena para teclado,
    //    colisiones, controles táctiles y el objeto de depuración. ──

    private togglePause (): void { this.pause.togglePause(); }
    private movePauseSelection (direction: number, event?: KeyboardEvent): void { this.pause.movePauseSelection(direction, event); }
    private confirmPauseSelection (event?: KeyboardEvent): void { this.pause.confirmPauseSelection(event); }
    private handlePaddleHit (paddle: Phaser.Physics.Arcade.Image, direction: 1 | -1): void { this.ballPhysics.handlePaddleHit(paddle, direction); }
    private updatePaddleVisuals (delta: number = 16): void { this.tezuka.updatePaddleVisuals(delta); }
    private updateTezukaEffects (delta: number): void { this.tezuka.updateTezukaEffects(delta); }
    private resetPaddles (): void { this.ballPhysics.resetPaddles(); }
    public applyWhitePaddleAbility (ability: WhitePaddleAbility): void { this.abilities.applyWhitePaddleAbility(ability); }
    private startCountdown (direction: 1 | -1 = 1): void { this.match.startCountdown(direction); }
    private toggleEasterEggTezuka (): void { this.abilities.toggleEasterEggTezuka(); }
    private toggleEasterEggIce (): void { this.abilities.toggleEasterEggIce(); }
    private toggleEasterEggYellow (): void { this.abilities.toggleEasterEggYellow(); }
    private toggleEasterEggWhite (): void { this.abilities.toggleEasterEggWhite(); }
    public toggleEasterEggPink (): void { this.abilities.toggleEasterEggPink(); }
    public toggleEasterEggPurple (): void { this.abilities.toggleEasterEggPurple(); }
    public toggleEasterEggOrange (): void { this.abilities.toggleEasterEggOrange(); }
    public toggleEasterEggRed (): void { this.abilities.toggleEasterEggRed(); }
    public cycleCpuPaddle (direction: -1 | 1): CpuPaddleChoice { return this.abilities.cycleCpuPaddle(direction); }
    private updateCountdown (time: number): void { this.match.updateCountdown(time); }
    private updateClock (delta: number): void { this.match.updateClock(delta); }
    public scorePoint (scorer: 1 | 2): void { this.match.scorePoint(scorer); }
    public serveBall (direction: 1 | -1): void { this.ballPhysics.serveBall(direction); }

    private restartGame (): void
    {
        this.paddleKiAuraP1?.destroy();
        this.paddleKiAuraP2?.destroy();
        this.tezukaCyclone?.destroy();
        this.worldOfIce.destroy();
        this.tannhauserServe.destroy();
        this.yellow.destroy();
        this.pause.hidePauseMenu();
        hideTouchControls();
        this.scene.start('Game', this.currentSettings);
    }

    private goToMenu (): void
    {
        this.paddleKiAuraP1?.destroy();
        this.paddleKiAuraP2?.destroy();
        this.tezukaCyclone?.destroy();
        this.worldOfIce.destroy();
        this.tannhauserServe.destroy();
        this.yellow.destroy();
        this.pause.hidePauseMenu();
        hideTouchControls();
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
            player1Score: this.player1Score,
            player2Score: this.player2Score,
            winner,
            suddenDeath: this.isSuddenDeath
        };

        this.hud.status.setText('GAME OVER');
        this.hud.status.setFontFamily(RETRO_FONT);
        this.cameras.main.fadeOut(450, 0, 0, 0);

        this.time.delayedCall(480, () => {
            this.scene.start('GameOver', result);
        });
    }
}
