import { Math as PhaserMath, Scene } from 'phaser';
import { PaddleAI } from '../ai/PaddleAI';
import { TezukaZoneManager } from '../logic/tezuka-zone';
import { IceAbilitiesManager } from '../logic/ice-abilities';
import { TezukaCycloneEffect } from '../effects/tezuka-cyclone';
import { PaddleKiAura } from '../effects/paddle-aura';
import { WorldOfIceEffect } from '../effects/world-of-ice';
import { TannhauserServeEffect } from '../effects/tannhauser-serve';
import { BallTrail } from '../effects/ball-trail';
import { RandomWhitePaddleManager, type WhitePaddleAbility } from '../logic/random-white-paddle';
import { ABILITIES } from '../config/abilities';
import { playMusic, playSfx } from '../audio/sound';
import {
    AI_CONFIG,
    BALL_BASE_SPEED,
    BALL_MAX_SPEED,
    BALL_RADIUS,
    BALL_SPEED_STEP,
    BOUNCES_PER_SPEED_LEVEL,
    COLORS,
    COUNTDOWN_DURATION_MS,
    DIFFICULTIES,
    GAME_HEIGHT,
    GAME_WIDTH,
    MATCH_DURATION_MS,
    MAX_BOUNCE_ANGLE,
    PADDLE_HEIGHT,
    PADDLE_WIDTH,
    RETRO_FONT,
    SERVE_DELAY_MS,
    SUDDEN_DEATH_MAX_SPEED
} from '../config/gameplay';
import type { Difficulty, GameMode, GameResult, GameSettings, MatchType, PaddleSkin } from '../types';
import { bindFullscreenKey, createGameTextures, drawNeonGrid } from '../ui/neon';
import { createHud, type HudElements } from '../ui/hud';
import { createPauseMenu, type PauseMenu } from '../ui/pause-menu';
import { createPlayerControls, combineInputs, updatePlayerPaddle } from '../ui/player-controls';
import { bindCollisions, createCourtObjects, type CourtObjects, resetPaddles } from '../logic/court';
import { initParticlesSafely, emitSparks } from '../particles';
import {
    initOrientationLock,
    initTouchControls,
    initPauseButton,
    showTouchControls,
    hideTouchControls,
    showNavigationControls,
    hideNavigationControls,
    clearOrientationCallbacks,
} from '../ui/touch-controls';

export class Game extends Scene
{
    private mode: GameMode = 'local';
    private matchType: MatchType = 'classic';
    private paddleSkinP1: PaddleSkin = 'white';
    private paddleSkinP2: PaddleSkin = 'cyan';
    private tezukaPlayer: 1 | 2 | null = null;
    private icePlayer: 1 | 2 | null = null;
    private paddleHitFlashP1 = 0;
    private paddleHitFlashP2 = 0;
    private difficulty: Difficulty = 'medium';

    private court!: CourtObjects;
    private leftPaddle!: Phaser.Physics.Arcade.Image;
    private rightPaddle!: Phaser.Physics.Arcade.Image;
    private ball!: Phaser.Physics.Arcade.Image;
    private cpuAI?: PaddleAI;
    private keys!: ReturnType<typeof createPlayerControls>;
    private tezukaZone!: TezukaZoneManager;
    private paddleKiAuraP1!: PaddleKiAura;
    private paddleKiAuraP2!: PaddleKiAura;
    private randomWhiteManager!: RandomWhitePaddleManager;
    /** ¿La paleta blanca ya golpeó la pelota en el punto actual? */
    private whiteHasHit = false;
    /** Tezuka seleccionada antes del primer golpe: se activa al golpear. */
    private whitePendingAbility: WhitePaddleAbility | null = null;
    private tezukaCyclone!: TezukaCycloneEffect;
    private suctionInside = false;

    private iceAbilities!: IceAbilitiesManager;
    private worldOfIce!: WorldOfIceEffect;
    private tannhauserServe!: TannhauserServeEffect;

    private hud!: HudElements;

    private player1Score = 0;
    private player2Score = 0;
    private elapsedMs = 0;
    private bounceCount = 0;
    private speedLevel = 0;
    private currentBallSpeed = BALL_BASE_SPEED;
    private lastTimerLabel = '';

    private isGameOver = false;
    private isSuddenDeath = false;
    private isServing = false;
    private serveInFlight = false;
    private isPaused = false;
    private isCountdown = false;
    private countdownStart = 0;
    private nextServeDirection: 1 | -1 = 1;
    private lastServeDirection: 1 | -1 | null = null; // Quién sirvió el punto anterior
    private currentSettings!: GameSettings;
    private touchInput = {
        p1: { up: false, down: false },
        p2: { up: false, down: false },
    };
    private pauseMenu!: PauseMenu;

    // ── Métodos públicos expuestos para la capa táctil (touch-controls.ts) ──
    public pauseGame (): void
    {
        if (this.isGameOver || this.isCountdown || this.isPaused) return;
        this.isPaused = true;
        this.pauseMenu.show();
        this.physics.world.pause();
        this.ballTrail?.update(this.ball.x, this.ball.y, false);
        hideTouchControls();
        showNavigationControls({
            onNavigate: (dir) => {
                if (dir === 'up') this.movePauseSelection(-1);
                else if (dir === 'down') this.movePauseSelection(1);
            },
            onSelect: () => this.confirmPauseSelection(),
            onBack: () => this.resumeGame()
        });
    }

    public resumeGame (): void
    {
        if (!this.isPaused) return;
        this.isPaused = false;
        this.pauseMenu.hide();
        this.physics.world.resume();
        hideNavigationControls();
        showTouchControls();
    }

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
    private sparkEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

    // --- Countdown en el centro ---
    private countdownText?: Phaser.GameObjects.Text;
    private countdownBg?: Phaser.GameObjects.Rectangle;

    constructor ()
    {
        super('Game');
    }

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

        if (this.mode === 'cpu')
        {
            this.cpuAI = new PaddleAI(this.rightPaddle, AI_CONFIG[this.difficulty]);

            // Easter egg: En modo 1 Player las teclas T y K permiten activar/alternar
            // silenciosamente Tezuka Zone o habilidades de Hielo (sin textos visibles en el HUD)
            this.input.keyboard!.addKey('T').on('down', () => this.toggleEasterEggTezuka());
            this.input.keyboard!.addKey('K').on('down', () => this.toggleEasterEggIce());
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

        if (this.mode === 'cpu')
        {
            const p1 = combineInputs(
                this.keys.UP.isDown || this.keys.W.isDown,
                this.keys.DOWN.isDown || this.keys.S.isDown,
                this.touchInput.p1
            );
            updatePlayerPaddle(this.leftPaddle, p1.up, p1.down);
            this.cpuAI?.update(delta, this.ball, this.currentBallSpeed);
        }
        else
        {
            const p1 = combineInputs(
                this.keys.W.isDown,
                this.keys.S.isDown,
                this.touchInput.p1
            );
            const p2 = combineInputs(
                this.keys.UP.isDown,
                this.keys.DOWN.isDown,
                this.touchInput.p2
            );

            const iceHitter = this.iceAbilities.getLastBallHitter() ?? this.icePlayer ?? 1;
            const p1Frozen = this.iceAbilities.isFrozen() && iceHitter === 2;
            const p2Frozen = this.iceAbilities.isFrozen() && iceHitter === 1;

            updatePlayerPaddle(this.leftPaddle, p1Frozen ? false : p1.up, p1Frozen ? false : p1.down);
            updatePlayerPaddle(this.rightPaddle, p2Frozen ? false : p2.up, p2Frozen ? false : p2.down);
        }

        // Update paddle visuals for Tezuka Zone feedback
        this.updatePaddleVisuals(delta);

        // Apply Tezuka effects if active
        if (!this.isGameOver)
        {
            this.updateTezukaEffects(delta);
        }

        // ── World of Ice y Tannhäuser Serve ──
        if (!this.isCountdown && this.iceAbilities.isEnabled())
        {
            this.iceAbilities.tick(
                delta,
                this.ball.x,
                this.ball.y,
                this.leftPaddle.x,
                this.leftPaddle.y,
                this.rightPaddle.x,
                this.rightPaddle.y
            );
            this.worldOfIce.renderCrystals(this.iceAbilities.getCrystals(), delta);
            this.worldOfIce.updateShatter(delta);
            this.tannhauserServe.update(delta);
            this.tannhauserServe.renderRail(this.ball.x, this.ball.y);

            // Congelar paleta del rival según corresponda; si no está congelado, limpiar el gráfico
            if (this.iceAbilities.isFrozen())
            {
                const iceHitter = this.iceAbilities.getLastBallHitter() ?? this.icePlayer ?? 1;
                const targetPaddle = iceHitter === 1 ? this.rightPaddle : this.leftPaddle;
                const targetBody = targetPaddle.body as Phaser.Physics.Arcade.Body;
                targetBody.setVelocityY(0);
                this.worldOfIce.renderFreezeBlock(targetPaddle.x, targetPaddle.y, delta);
            }
            else
            {
                // Limpiar inmediatamente el bloque de hielo si ya no está congelado
                this.worldOfIce.clearFreezeBlock();
            }

            // Detectar golpe de bola contra cristales de hielo
            const hitIndex = this.iceAbilities.findCrystalHit(this.ball.x, this.ball.y);
            if (hitIndex >= 0)
            {
                const isIceOwnerHit = (this.icePlayer !== null && this.iceAbilities.getLastBallHitter() === this.icePlayer) ||
                    (this.randomWhiteManager.isWhitePlayer(this.iceAbilities.getLastBallHitter()) && this.randomWhiteManager.getCurrentAbility() === 'world_of_ice');

                if (isIceOwnerHit)
                {
                    // El usuario de la habilidad golpeó: se rompen TODOS los cristales y se regeneran tras el delay
                    const brokenCrystals = this.iceAbilities.shatterAllAndScheduleRespawn();
                    for (const bc of brokenCrystals)
                    {
                        this.worldOfIce.playShatter(bc.x, bc.y);
                    }

                    playSfx(this, 'ice_crush');

                    // Congela al rival (únicamente su movimiento, sin desactivar sus habilidades)
                    // Sin mensajes en el HUD: el bloque de hielo comunica el efecto.
                    this.iceAbilities.freezeOpponent(ABILITIES.ICE.FREEZE_DURATION_MS);
                }
                else
                {
                    // La paleta enemiga dio el golpe (o saque inicial): se rompe solo el cristal que toca la trayectoria y NO se regenera
                    const broken = this.iceAbilities.shatterSingleWithoutRespawn(hitIndex);
                    if (broken)
                    {
                        this.worldOfIce.playShatter(broken.x, broken.y);
                    }

                    playSfx(this, 'ice_crush');
                }
            }
        }
        else
        {
            this.worldOfIce.clearFreezeBlock();
        }

        this.updateWalls();
        this.checkForGoal();

        // --- Rastro de la bola (mismo sistema fluido que en el menú) ---
        this.ballTrail.update(this.ball.x, this.ball.y, this.ball.visible && !this.isServing);
    }

    private togglePause (): void
    {
        if (this.isGameOver || this.isCountdown)
        {
            return;
        }

        if (this.isPaused)
        {
            this.resumeGame();
        }
        else
        {
            this.pauseGame();
        }
    }

    private updatePaddleVisuals (delta: number = 16): void
    {
        if (this.paddleHitFlashP1 > 0)
        {
            this.paddleHitFlashP1 -= delta;
        }
        if (this.paddleHitFlashP2 > 0)
        {
            this.paddleHitFlashP2 -= delta;
        }

        this.tezukaZone.updatePaddleVisual(this.leftPaddle, 1);
        this.tezukaZone.updatePaddleVisual(this.rightPaddle, 2);

        // Ambas paletas tienen su aura correspondiente según su estilo seleccionado (blanca, verde o celeste)
        this.paddleKiAuraP1.update(this.leftPaddle, true, this.paddleHitFlashP1 > 0, delta);
        this.paddleKiAuraP2.update(this.rightPaddle, true, this.paddleHitFlashP2 > 0, delta);
    }

    private updateTezukaEffects (delta: number): void
    {
        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        let proximity = 0;

        if (this.tezukaPlayer === 1 && body.velocity.x < 0 && this.tezukaZone.isTezukaZoneActive(1))
        {
            proximity = this.tezukaZone.applyZoneEffect(this.ball, this.leftPaddle, delta, 1);
            this.updateSuctionVisual(this.leftPaddle, proximity, delta);
        }
        else if (this.tezukaPlayer === 2 && body.velocity.x > 0 && this.tezukaZone.isTezukaZoneActive(2))
        {
            proximity = this.tezukaZone.applyZoneEffect(this.ball, this.rightPaddle, delta, 2);
            this.updateSuctionVisual(this.rightPaddle, proximity, delta);
        }
        else
        {
            this.tezukaCyclone.clearZone();
        }

        // La animación de activación de la Phantom se actualiza siempre,
        // aunque la Tezuka Zone no esté atrayendo la bola.
        this.tezukaCyclone.updatePhantomBurst(delta);
    }

    private updateSuctionVisual (paddle: Phaser.Physics.Arcade.Image, proximity: number, delta: number): void
    {
        const entered = proximity > 0 && !this.suctionInside;
        this.suctionInside = proximity > 0;

        if (proximity <= 0)
        {
            this.tezukaCyclone.clearZone();
            return;
        }

        const faceX = paddle.x < GAME_WIDTH / 2
            ? paddle.x + (PADDLE_WIDTH / 2)
            : paddle.x - (PADDLE_WIDTH / 2);

        if (entered)
        {
            this.tezukaCyclone.triggerEntryPulse(faceX, paddle.y);
        }

        this.tezukaCyclone.update(
            paddle,
            this.ball,
            proximity,
            delta,
            this.tezukaZone.getInfluenceWidth()
        );
    }

    private movePauseSelection (direction: number, event?: KeyboardEvent): void
    {
        if (event?.repeat)
        {
            return;
        }

        this.pauseMenu.moveSelection(direction);
    }

    private confirmPauseSelection (event?: KeyboardEvent): void
    {
        if (event?.repeat)
        {
            return;
        }

        this.pauseMenu.confirm();
    }

    private hidePauseMenu (): void
    {
        this.isPaused = false;
        this.pauseMenu.hide();
        this.physics.world.resume();
        hideNavigationControls();
        showTouchControls();
    }

    private restartGame (): void
    {
        this.paddleKiAuraP1?.destroy();
        this.paddleKiAuraP2?.destroy();
        this.tezukaCyclone?.destroy();
        this.worldOfIce.destroy();
        this.tannhauserServe.destroy();
        this.hidePauseMenu();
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
        this.hidePauseMenu();
        hideTouchControls();
        this.scene.start('MainMenu');
    }

            private startCountdown (direction: 1 | -1 = 1): void
    {
        this.isCountdown = true;
        this.isServing = true;
        this.nextServeDirection = direction;
        this.lastServeDirection = direction;
        this.stopBall();
        this.resetPaddles();
        
        this.tezukaZone.resetRound();
        this.iceAbilities.resetRound();
        this.suctionInside = false;
        this.serveInFlight = false;
        this.paddleKiAuraP1?.clear();
        this.paddleKiAuraP2?.clear();
        this.tezukaCyclone?.clear();
        this.worldOfIce.clear();
        this.tannhauserServe.endServe();
        this.randomWhiteManager?.resetRound();
        this.whiteHasHit = false;
        this.whitePendingAbility = null;
        this.updatePaddleVisuals();

        // En modo 2 vs 2, preparar la habilidad de la paleta blanca para el saque / recepción
        const firstHitter: 1 | 2 = direction === 1 ? 2 : 1;
        if (this.randomWhiteManager?.isEnabled())
        {
            const initialAbility = this.randomWhiteManager.prepareForServe(firstHitter);
            this.applyWhitePaddleAbility(initialAbility);
        }

        // Si K estaba activo, regenerar los 3 cristales para la nueva ronda
        if (this.iceAbilities.isEnabled())
        {
            this.iceAbilities.ensureCrystals(
                this.ball.x,
                this.ball.y,
                this.leftPaddle.x,
                this.leftPaddle.y,
                this.rightPaddle.x,
                this.rightPaddle.y
            );
        }

        this.ball.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        this.ball.setVisible(true);
        // Se fija en el primer update con el tiempo real del reloj (evita desfases en create)
        this.countdownStart = -1;

        // Limpiar elementos previos si existieran
        this.countdownText?.destroy();
        this.countdownBg?.destroy();

        // Fondo oscuro para que el número resalte en el centro
        this.countdownBg = this.add.rectangle(400, 300, 160, 140, 0x000000, 0.85);
        this.countdownBg.setStrokeStyle(2, 0xffffff, 0.4);
        this.countdownBg.setDepth(50);

        // Texto del countdown en el centro de la pantalla
        this.countdownText = this.add.text(400, 300, '3', {
            fontFamily: RETRO_FONT,
            fontSize: 72,
            color: '#ffffff',
        })
        .setOrigin(0.5)
        .setDepth(51);

        this.hud.status.setText('');
    }

    private updateCountdown (time: number): void
    {
        if (this.countdownStart < 0)
        {
            this.countdownStart = time;
        }

        const elapsed = time - this.countdownStart;
        const remaining = COUNTDOWN_DURATION_MS - elapsed;

        if (remaining <= 0)
        {
            this.isCountdown = false;
            this.isServing = false;
            this.countdownText?.destroy();
            this.countdownText = undefined;
            this.countdownBg?.destroy();
            this.countdownBg = undefined;
            this.hud.status.setText('');
            this.serveBall(this.nextServeDirection);
            return;
        }

        const secondsLeft = Math.ceil(remaining / 1000);

        if (secondsLeft > 0 && this.countdownText)
        {
            this.countdownText.setText(String(secondsLeft));
        }
    }

    private resetPaddles (): void
    {
        resetPaddles(this.leftPaddle, this.rightPaddle);
    }

    private updateClock (delta: number): void
    {
        if (this.matchType !== 'classic')
        {
            this.elapsedMs += delta;
            const totalSeconds = Math.floor(this.elapsedMs / 1000);
            const minutes = Math.floor(totalSeconds / 60);
            const seconds = totalSeconds % 60;
            const label = `${minutes}:${seconds.toString().padStart(2, '0')}`;

            if (label !== this.lastTimerLabel)
            {
                this.lastTimerLabel = label;
                this.hud.timer.setText(label);
            }
            return;
        }

        if (this.isSuddenDeath)
        {
            return;
        }

        this.elapsedMs = Math.min(this.elapsedMs + delta, MATCH_DURATION_MS);

        const remainingMs = MATCH_DURATION_MS - this.elapsedMs;
        const totalSeconds = Math.ceil(remainingMs / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        const label = `${minutes}:${seconds.toString().padStart(2, '0')}`;

        if (label !== this.lastTimerLabel)
        {
            this.lastTimerLabel = label;
            this.hud.timer.setText(label);
        }

        if (remainingMs > 0)
        {
            return;
        }

        if (this.player1Score === this.player2Score)
        {
            this.enterSuddenDeath();
        }
        else
        {
            this.finishGame();
        }
    }

            private updateWalls (): void
    {
        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        const velocityY = body.velocity.y;

        // Tannhäuser elimina el rebote vertical: al tocar una pared, la pelota
        // queda dentro del campo y continúa horizontalmente hacia la otra paleta.
        if (this.iceAbilities.isTannhauserServeActive())
        {
            if (this.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
            {
                this.ball.setY(BALL_RADIUS);
                body.setVelocityY(0);
            }
            else if (this.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
            {
                this.ball.setY(GAME_HEIGHT - BALL_RADIUS);
                body.setVelocityY(0);
            }
            return;
        }

        if (this.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
        {
            this.ball.setY(BALL_RADIUS);
            this.resolveWallBounce(body, 1);
            this.registerBounce();
            this.tezukaZone.registerWallHit();
            // ... resto
        }

        if (this.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
        {
            this.ball.setY(GAME_HEIGHT - BALL_RADIUS);
            this.resolveWallBounce(body, -1);
            this.registerBounce();
            this.tezukaZone.registerWallHit();
            // ... resto
        }
    }

    /**
     * Refleja la pelota contra una pared.
     * Si la Tezuka Phantom está activa (o se activa con este mismo rebote),
     * el componente vertical del rebote se reduce al 30% y el horizontal se
     * compensa para conservar la velocidad total. Así la pelota no sale
     * disparada en diagonal, sino que se desliza casi plana junto a la pared.
     *
     * @param direction -1 para la pared inferior (sale hacia arriba), 1 para la superior.
     */
    private resolveWallBounce (
        body: Phaser.Physics.Arcade.Body,
        direction: 1 | -1
    ): void
    {
        if (!this.tezukaZone.shouldApplyPhantomBounce())
        {
            body.setVelocityY(direction * Math.abs(body.velocity.y));
            return;
        }

        const speed = Math.hypot(body.velocity.x, body.velocity.y);
        const newVy = Math.abs(body.velocity.y) * this.tezukaZone.getPhantomReboundScale();
        const newVxMag = Math.sqrt(Math.max(25, (speed * speed) - (newVy * newVy)));
        const newVx = body.velocity.x < 0 ? -newVxMag : newVxMag;

        body.setVelocity(newVx, direction * newVy);
    }

    private checkForGoal (): void
    {
        if (this.isServing)
        {
            return;
        }

        if (this.ball.x < -BALL_RADIUS)
        {
            this.scorePoint(2);
        }
        else if (this.ball.x > GAME_WIDTH + BALL_RADIUS)
        {
            this.scorePoint(1);
        }
    }

        private handlePaddleHit (paddle: Phaser.Physics.Arcade.Image, direction: 1 | -1): void
    {
        if (this.isGameOver) return;

        const currentTime = this.time.now;
        const player = direction === 1 ? 1 : 2;

        if (player === 1)
        {
            this.paddleHitFlashP1 = 180;
        }
        else
        {
            this.paddleHitFlashP2 = 180;
        }
        
        const isCornerHit = this.tezukaZone.isCornerHit(paddle, this.ball.x, this.ball.y);
        
        // El manager ahora decide si es Zone o Phantom internamente
        this.tezukaZone.handlePaddleHit(player, isCornerHit, currentTime);

        // Registrar quién golpeó por última vez (para World of Ice)
        this.iceAbilities.setLastBallHitter(player);

        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        const isServeHit = this.serveInFlight;
        const tannhauserWasActive = this.iceAbilities.isTannhauserServeActive();
        const isWhiteHitter = this.randomWhiteManager?.isWhitePlayer(player) ?? false;
        const whiteAbility = this.randomWhiteManager?.getCurrentAbility() ?? 'none';

        // Tannhäuser Serve solo puede aplicarse durante la fase de saque
        // (primer golpe con serveInFlight activo), nunca a mitad de un peloteo.
        const isTannhauserServe = isServeHit && (
            (player === this.icePlayer && this.iceAbilities.isEnabled()) ||
            (isWhiteHitter && whiteAbility === 'tannhauser_serve')
        );
        const relativeImpact = PhaserMath.Clamp(
            (this.ball.y - paddle.y) / (PADDLE_HEIGHT / 2),
            -1,
            1
        );

        // El golpe siempre usa la física normal de la paleta. Tannhäuser se
        // activa después del golpe inicial y altera únicamente el rebote en pared.
        const angle = relativeImpact * MAX_BOUNCE_ANGLE;
        body.setVelocity(
            Math.cos(angle) * this.currentBallSpeed * direction,
            Math.sin(angle) * this.currentBallSpeed
        );

        if (tannhauserWasActive)
        {
            this.iceAbilities.endServe();
            this.tannhauserServe.endServe();
        }

        if (isTannhauserServe)
        {
            this.iceAbilities.beginServe();
            this.tannhauserServe.beginServe(this.ball.x, this.ball.y, angle);
        }

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        this.ball.setX(direction === 1 ? paddle.x + edgeOffset : paddle.x - edgeOffset);

        // El primer golpe termina la fase de velocidad reducida; el efecto
        // Tannhäuser permanece hasta que la pelota vuelve a tocar una paleta.
        this.serveInFlight = false;
        this.registerBounce();
        playSfx(this, 'paddle_hit');

        if (isWhiteHitter)
        {
            // La paleta blanca ya golpeó la pelota en este punto.
            this.whiteHasHit = true;

            // Efecto visual de la Phantom en cada devolución de la paleta blanca.
            if (whiteAbility === 'tezuka_phantom')
            {
                this.tezukaCyclone.triggerPhantomBurst(paddle.x, paddle.y);
                this.tezukaZone.setPhantomActive(player, true);
            }

            // Si Tezuka se eligió antes del primer golpe, se activa aquí.
            if (this.whitePendingAbility)
            {
                if (this.whitePendingAbility === 'tezuka_zone')
                {
                    this.tezukaPlayer = player;
                    this.tezukaZone.setZoneActive(player, true);
                }
                else if (this.whitePendingAbility === 'tezuka_phantom')
                {
                    this.tezukaZone.setPhantomActive(player, true);
                }

                this.whitePendingAbility = null;
            }
        }

        // Si el golpeador fue el rival de la paleta blanca en 2 vs 2, la paleta blanca cambia aleatoriamente su habilidad para la recepción
        if (this.randomWhiteManager?.isEnabled() && !isWhiteHitter)
        {
            const nextAbility = this.randomWhiteManager.onRivalHit();
            this.applyWhitePaddleAbility(nextAbility);
        }

        // 3. Efectos visuales del rebote
        const sparkColor = direction === 1 ? COLORS.player1 : COLORS.player2;
        emitSparks(this.sparkEmitter, this.ball.x, this.ball.y, sparkColor, 10);

        const shakeIntensity = Math.abs(relativeImpact) > 0.7 ? 70 : 45;
        this.cameras.main.shake(shakeIntensity, 0.0015);

        // 4. Le avisamos a Tezuka Zone que este jugador acaba de devolver la pelota
        // (Esto quita el color azul/rojo de la paleta del rival y resetea las paredes)
        this.tezukaZone.onOpponentHit(player);
    }

    private registerBounce (): void
    {
        // Durante el saque la velocidad se mantiene fija en la mitad del máximo
        // hasta que se produce el primer golpe de paleta.
        if (this.serveInFlight)
        {
            return;
        }

        this.bounceCount += 1;

        const nextLevel = Math.floor(this.bounceCount / BOUNCES_PER_SPEED_LEVEL);

        if (nextLevel <= this.speedLevel)
        {
            return;
        }

        this.speedLevel = nextLevel;

        const maxSpeed = this.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const nextSpeed = Math.min(
            BALL_BASE_SPEED + (this.speedLevel * BALL_SPEED_STEP),
            maxSpeed
        );

        if (nextSpeed === this.currentBallSpeed)
        {
            return;
        }

        this.currentBallSpeed = nextSpeed;
        this.applyCurrentBallSpeed();
    }

    private applyCurrentBallSpeed (): void
    {
        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);

        if (currentSpeed === 0)
        {
            return;
        }

        const maxSpeed = this.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const targetSpeed = Math.min(this.currentBallSpeed, maxSpeed);
        const factor = targetSpeed / currentSpeed;
        body.setVelocity(body.velocity.x * factor, body.velocity.y * factor);
    }

    private scorePoint (scorer: 1 | 2): void
    {
        if (this.isGameOver)
        {
            return;
        }

        if (scorer === 1)
        {
            this.player1Score += 1;
        }
        else
        {
            this.player2Score += 1;
        }

        this.hud.scoreP1.setText(String(this.player1Score));
        this.hud.scoreP2.setText(String(this.player2Score));
        playSfx(this, 'score');
        this.isServing = true;
        this.stopBall();
        this.cameras.main.shake(100, 0.0025);

        // Chispas de gol en el centro
        emitSparks(this.sparkEmitter, GAME_WIDTH / 2, GAME_HEIGHT / 2, COLORS.timer, 15);

        if (this.randomWhiteManager?.isEnabled())
        {
            this.randomWhiteManager.resetRound();
        }

        if (this.isSuddenDeath)
        {
            this.finishGame();
            return;
        }

        if (this.matchType === 'best_of_3')
        {
            if (this.player1Score >= 3 || this.player2Score >= 3)
            {
                this.finishGame();
                return;
            }
            this.updateMatchHudStatus();
        }
        else if (this.matchType === 'tennis')
        {
            const maxScore = Math.max(this.player1Score, this.player2Score);
            const diff = Math.abs(this.player1Score - this.player2Score);

            if (maxScore >= 6 && diff >= 2)
            {
                this.finishGame();
                return;
            }
            this.updateMatchHudStatus();
        }

        this.ball.setVisible(false);

        // Alternancia estricta: después de cada punto sirve quien NO sirvió el anterior.
        // Importa sin importar quién va ganando.
        const serverDirection: 1 | -1 = this.lastServeDirection === 1 ? -1 : 1;
        this.lastServeDirection = serverDirection;

        this.time.delayedCall(SERVE_DELAY_MS, () => {
            if (!this.isGameOver)
            {
                this.startCountdown(serverDirection);
            }
        });
    }

    private toggleEasterEggTezuka (): void
    {
        if (this.mode !== 'cpu' || this.isGameOver) return;
        const current = this.tezukaZone.isEnabled(1);
        const next = !current;
        this.tezukaZone.setEnabled(1, next);
        this.tezukaPlayer = next ? 1 : null;
        if (next) {
            this.paddleSkinP1 = 'green';
            this.paddleKiAuraP1.setSkin('green');
            // Si Tezuka se activa, desactivamos hielo para evitar conflicto de paleta
            this.iceAbilities.setEnabled(false);
            this.icePlayer = null;
            this.worldOfIce.clear();
        } else {
            this.paddleSkinP1 = 'white';
            this.paddleKiAuraP1.setSkin('white');
            this.tezukaCyclone.clearZone();
        }
    }

    private toggleEasterEggIce (): void
    {
        if (this.mode !== 'cpu' || this.isGameOver) return;
        const current = this.iceAbilities.isEnabled();
        const next = !current;
        this.iceAbilities.setEnabled(next);
        this.icePlayer = next ? 1 : null;
        if (next) {
            this.paddleSkinP1 = 'cyan';
            this.paddleKiAuraP1.setSkin('cyan');
            this.iceAbilities.ensureCrystals(
                this.ball.x,
                this.ball.y,
                this.leftPaddle.x,
                this.leftPaddle.y,
                this.rightPaddle.x,
                this.rightPaddle.y
            );
            // Si Hielo se activa, desactivamos Tezuka para P1
            this.tezukaZone.setEnabled(1, false);
            this.tezukaPlayer = null;
            this.tezukaCyclone.clearZone();
        } else {
            this.paddleSkinP1 = 'white';
            this.paddleKiAuraP1.setSkin('white');
            this.worldOfIce.clear();
        }
    }

    private applyWhitePaddleAbility (ability: WhitePaddleAbility): void
    {
        const whitePlayer = this.randomWhiteManager?.getWhitePlayer();
        if (!whitePlayer) return;

        const rivalPlayer: 1 | 2 = whitePlayer === 1 ? 2 : 1;
        const rivalSkin = whitePlayer === 1 ? this.paddleSkinP2 : this.paddleSkinP1;

        // La paleta blanca conserva siempre su color y aura originales.
        // La habilidad activa es secreta: no se anuncia en el HUD ni tiñe la paleta.

        // Limpiar la habilidad temporal de Tezuka del jugador blanco antes de
        // aplicar la nueva. El estado del rival nunca se toca.
        this.tezukaZone.setEnabled(whitePlayer, false);
        this.tezukaCyclone?.clearZone();
        this.tezukaPlayer = rivalSkin === 'green' ? rivalPlayer : null;

        // Tezuka Zone/Phantom solo pueden activarse después de que la paleta
        // blanca haya golpeado la pelota al menos una vez en el punto actual.
        const isTezukaAbility = ability === 'tezuka_zone' || ability === 'tezuka_phantom';
        this.whitePendingAbility = isTezukaAbility && !this.whiteHasHit ? ability : null;
        if (this.whitePendingAbility)
        {
            return;
        }

        switch (ability)
        {
            case 'tannhauser_serve':
                // Habilidad de saque: no requiere estado persistente.
                break;

            case 'tezuka_zone':
                this.tezukaPlayer = whitePlayer;
                this.tezukaZone.setZoneActive(whitePlayer, true);
                break;

            case 'tezuka_phantom':
                this.tezukaPlayer = whitePlayer;
                this.tezukaZone.setPhantomActive(whitePlayer, true);
                break;

            case 'world_of_ice':
                this.icePlayer = whitePlayer;
                this.iceAbilities.setEnabled(true);
                this.iceAbilities.ensureCrystals(
                    this.ball.x,
                    this.ball.y,
                    this.leftPaddle.x,
                    this.leftPaddle.y,
                    this.rightPaddle.x,
                    this.rightPaddle.y
                );
                break;

            default:
                break;
        }

        // Si la nueva habilidad no es World of Ice, el hielo vuelve a su dueño
        // legítimo (la paleta celeste) o se apaga si nadie lo está usando.
        if (ability !== 'world_of_ice')
        {
            if (rivalSkin === 'cyan')
            {
                this.icePlayer = rivalPlayer;
            }
            else
            {
                this.icePlayer = null;
                this.iceAbilities.setEnabled(false);
                this.worldOfIce.clear();
            }
        }
    }

    private updateMatchHudStatus (): void
    {
        if (this.matchType === 'best_of_3')
        {
            if (this.player1Score === 2 && this.player2Score === 2)
            {
                this.hud.status.setText('VS LOCAL  DECIDING POINT');
                this.hud.status.setColor('#ff4d00');
            }
            else if (this.player1Score === 2)
            {
                this.hud.status.setText('VS LOCAL  MATCH POINT P1');
                this.hud.status.setColor('#c8ff00');
            }
            else if (this.player2Score === 2)
            {
                this.hud.status.setText('VS LOCAL  MATCH POINT P2');
                this.hud.status.setColor('#c8ff00');
            }
            else
            {
                this.hud.status.setText('VS LOCAL  FIRST TO 3');
                this.hud.status.setColor('#888888');
            }
        }
        else if (this.matchType === 'tennis')
        {
            const p1 = this.player1Score;
            const p2 = this.player2Score;

            if (p1 >= 5 && p2 >= 5)
            {
                if (p1 === p2)
                {
                    this.hud.status.setText('VS LOCAL  DEUCE');
                    this.hud.status.setColor('#ffe600');
                }
                else if (p1 === p2 + 1)
                {
                    this.hud.status.setText('VS LOCAL  ADVANTAGE P1');
                    this.hud.status.setColor('#c8ff00');
                }
                else if (p2 === p1 + 1)
                {
                    this.hud.status.setText('VS LOCAL  ADVANTAGE P2');
                    this.hud.status.setColor('#c8ff00');
                }
            }
            else if (p1 === 5 && p2 < 5)
            {
                this.hud.status.setText('VS LOCAL  SET POINT P1');
                this.hud.status.setColor('#c8ff00');
            }
            else if (p2 === 5 && p1 < 5)
            {
                this.hud.status.setText('VS LOCAL  SET POINT P2');
                this.hud.status.setColor('#c8ff00');
            }
            else
            {
                this.hud.status.setText('VS LOCAL  TENNIS');
                this.hud.status.setColor('#888888');
            }
        }
    }

    private serveBall (direction: 1 | -1): void
    {
        const body = this.ball.body as Phaser.Physics.Arcade.Body;

        // La pelota conserva la salida normal desde el centro a velocidad reducida.
        // Tannhäuser se activa cuando P1 golpea por primera vez la pelota.

        const angle = PhaserMath.FloatBetween(-0.42, 0.42);

        // El saque sale a la mitad de la velocidad máxima activa para dar tiempo
        // de reacción. Al primer golpe de paleta se recupera la velocidad normal.
        const maxSpeed = this.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const serveSpeed = maxSpeed / 2;

        this.resetPaddles();
        this.ball.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        this.ballTrail?.reset(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        this.ball.setVisible(true);
        body.setVelocity(
            Math.cos(angle) * serveSpeed * direction,
            Math.sin(angle) * serveSpeed
        );

        this.serveInFlight = true;
        this.isServing = false;
    }

    private stopBall (): void
    {
        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        body.setVelocity(0, 0);
    }

    private enterSuddenDeath (): void
    {
        this.isSuddenDeath = true;
        const body = this.ball.body as Phaser.Physics.Arcade.Body;
        body.setMaxVelocity(SUDDEN_DEATH_MAX_SPEED * 1.2, SUDDEN_DEATH_MAX_SPEED * 1.2);

        this.hud.timer.setText('SUDDEN DEATH');
        this.hud.timer.setFontSize(14);
        this.hud.timer.setFontFamily(RETRO_FONT);
        this.hud.timer.setColor('#ff4d00');
        this.hud.status.setText('NEXT POINT WINS');
        this.hud.status.setColor('#ff4d00');
        this.cameras.main.flash(180, 255, 77, 0);
    }

    private finishGame (): void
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
        this.paddleKiAuraP1?.clear();
        this.paddleKiAuraP2?.clear();
        this.tezukaCyclone?.clear();
        this.stopBall();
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
