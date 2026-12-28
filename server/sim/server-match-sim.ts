import type {
    GameFxEvent,
    GameSnapshotPayload,
    GuestInputPayload,
    OnlineGameResult,
    OnlineMatchType,
    OnlinePaddleSkin,
} from '../../shared/online-protocol';
import { ABILITIES } from '../../src/game/config/abilities';
import { BALL_BASE_SPEED, BALL_MAX_SPEED, BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH, MATCH_DURATION_MS, PADDLE_HEIGHT, PADDLE_MARGIN, PLAYER_MAX_SPEED, PLAYER_SPEED } from '../../src/game/config/gameplay';
import { TezukaZoneManager } from '../../src/game/logic/tezuka-zone';
import { IceAbilitiesManager } from '../../src/game/logic/ice-abilities';
import { RandomWhitePaddleManager, type WhitePaddleAbility } from '../../src/game/logic/random-white-paddle';
import { YellowAbilitiesManager } from '../../src/game/logic/yellow-abilities';
import { RedAbilitiesManager } from '../../src/game/logic/red-abilities';
import { PurpleAbilitiesManager } from '../../src/game/logic/purple-abilities';
import { BrownAbilitiesManager } from '../../src/game/logic/brown-abilities';
import { GrayAbilitiesManager } from '../../src/game/logic/gray-abilities';
import { BlackAbilitiesManager } from '../../src/game/logic/black-abilities';
import { DarkGreenAbilitiesManager } from '../../src/game/logic/dark-green-abilities';
import { BlueAbilitiesManager } from '../../src/game/logic/blue-abilities';
import { EntakuShotManager } from '../../src/game/logic/entaku-shot';
import { PaddleKiAura } from '../../src/game/effects/paddle-aura';
import { TezukaCycloneEffect } from '../../src/game/effects/tezuka-cyclone';
import { WorldOfIceEffect } from '../../src/game/effects/world-of-ice';
import { TannhauserServeEffect } from '../../src/game/effects/tannhauser-serve';
import { SpinServeEffect } from '../../src/game/effects/spin-serve';
import { SynchroCloneEffect } from '../../src/game/effects/synchro-clone';
import { KaFireEffect } from '../../src/game/effects/ka-fire';
import { FuWindEffect } from '../../src/game/effects/fu-wind';
import { HadoukyuAuraEffect } from '../../src/game/effects/hadoukyu-aura';
import { ZeroShikiController } from '../../src/game/effects/zero-shiki';
import { AbilityController } from '../../src/game/scenes/game/ability-controller';
import { IceController } from '../../src/game/scenes/game/ice-controller';
import { TezukaController } from '../../src/game/scenes/game/tezuka-controller';
import { YellowController } from '../../src/game/scenes/game/yellow-controller';
import { RedController } from '../../src/game/scenes/game/red-controller';
import { PurpleController } from '../../src/game/scenes/game/purple-controller';
import { BrownController } from '../../src/game/scenes/game/brown-controller';
import { GrayController } from '../../src/game/scenes/game/gray-controller';
import { RaiController } from '../../src/game/scenes/game/rai-controller';
import { DarkGreenController } from '../../src/game/scenes/game/dark-green-controller';
import { BlueController } from '../../src/game/scenes/game/blue-controller';
import { EntakuController } from '../../src/game/scenes/game/entaku-controller';
import { BallPhysics } from '../../src/game/scenes/game/ball-physics';
import { MatchController } from '../../src/game/scenes/game/match-controller';
import type { GameScene } from '../../src/game/scenes/game/scene-api';
import { HeadlessGameObject, HeadlessPhysicsWorld, HeadlessTime, HeadlessTweens } from './headless-objects';
import { buildAuthoritativeSnapshot } from './snapshot-builder';

const SNAPSHOT_INTERVAL_MS = 16;
const IDLE_SNAPSHOT_INTERVAL_MS = 120;

export interface ServerMatchConfig { roomCode: string; matchType: OnlineMatchType; paddleSkinP1: OnlinePaddleSkin; paddleSkinP2: OnlinePaddleSkin; hostNickname: string; guestNickname: string; }
export interface ServerMatchCallbacks { onSnapshot(snapshot: GameSnapshotPayload): void; onFx(events: GameFxEvent[]): void; onGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void; }
interface PlayerNetInput { up: boolean; down: boolean; y?: number; receivedAt: number; }

export class ServerMatchSim {
    public readonly mode = 'online' as const;
    public readonly matchType: OnlineMatchType;
    public readonly paddleSkinP1: OnlinePaddleSkin;
    public readonly paddleSkinP2: OnlinePaddleSkin;
    public readonly tezukaPlayer: 1 | 2 | null;
    public readonly icePlayer: 1 | 2 | null;
    public paddleHitFlashP1 = 0;
    public paddleHitFlashP2 = 0;
    public currentP1Speed = PLAYER_SPEED;
    public currentP2Speed = PLAYER_SPEED;

    public readonly physicsWorld = new HeadlessPhysicsWorld();
    public readonly time = new HeadlessTime();
    public readonly tweens = new HeadlessTweens();
    public readonly isAudioSuppressed = false;

    public readonly leftPaddle: HeadlessGameObject;
    public readonly rightPaddle: HeadlessGameObject;
    public readonly ball: HeadlessGameObject;
    public readonly touchInput = { p1: { up: false, down: false }, p2: { up: false, down: false } };

    public readonly add: Record<string, (...args: unknown[]) => HeadlessGameObject>;
    public readonly make = { graphics: () => new HeadlessGameObject(), image: () => new HeadlessGameObject() };
    public readonly physics: { world: HeadlessPhysicsWorld; add: { image: (x: number, y: number, k?: string) => HeadlessGameObject; collider: (a: HeadlessGameObject, b: HeadlessGameObject, cb: () => void) => unknown } };
    public readonly cameras = { main: { shake: (d = 100, i = 0.0025) => this.emitOnlineFx({ type: 'shake', duration: d, intensity: i }), flash: (d = 120, r = 255, g = 255, b = 255) => this.emitOnlineFx({ type: 'flash', duration: d, r, g, b }), fadeOut: () => {} } };
    public readonly textures = { exists: () => false, get: () => null, remove: () => {}, createCanvas: () => null };
    public readonly cache = { audio: { exists: () => true } };
    public readonly sound = { play: (key: string) => this.queueSfx(key) };

    public readonly hud = { scoreP1: new HeadlessGameObject(), scoreP2: new HeadlessGameObject(), timer: new HeadlessGameObject(), status: new HeadlessGameObject() };
    public readonly ballTrail = { update() {}, reset() {}, destroy() {} }; public readonly sparkEmitter = { tint: 0xffffff, setPosition() { return this; }, set particleTint(v: number) { this.tint = v; }, get particleTint() { return this.tint; }, explode: () => {} };

    public readonly tezukaZone: TezukaZoneManager;
    public readonly tezukaCyclone: TezukaCycloneEffect;
    public readonly paddleKiAuraP1: PaddleKiAura;
    public readonly paddleKiAuraP2: PaddleKiAura;
    public suctionInside = false;

    public readonly iceAbilities: IceAbilitiesManager;
    public readonly worldOfIce: WorldOfIceEffect;
    public readonly tannhauserServe: TannhauserServeEffect;
    public readonly yellowAbilities: YellowAbilitiesManager;
    public readonly spinServe: SpinServeEffect;
    public readonly synchroClone: SynchroCloneEffect;
    public readonly redAbilities: RedAbilitiesManager;
    public readonly purpleAbilities: PurpleAbilitiesManager;
    public readonly brownAbilities: BrownAbilitiesManager;
    public readonly grayAbilities: GrayAbilitiesManager;
    public readonly blackAbilities: BlackAbilitiesManager;
    public readonly darkGreenAbilities: DarkGreenAbilitiesManager;
    public readonly blueAbilities: BlueAbilitiesManager;
    public readonly entakuAbilities: EntakuShotManager;
    public readonly randomWhiteManager: RandomWhitePaddleManager;
    public whiteHasHit = false;
    public whitePendingAbility: WhitePaddleAbility | null = null;
    public pinkWonderCastleActive = false;

    public readonly abilities: AbilityController;
    public readonly ice: IceController;
    public readonly tezuka: TezukaController;
    public readonly yellow: YellowController;
    public readonly red: RedController;
    public readonly purple: PurpleController;
    public readonly brown: BrownController;
    public readonly gray: GrayController;
    public readonly rai: RaiController;
    public readonly kaFire: KaFireEffect;
    public readonly fuWind: FuWindEffect;
    public readonly hadoukyuAura: HadoukyuAuraEffect;
    public readonly zeroShiki: ZeroShikiController;
    public readonly darkGreen: DarkGreenController;
    public readonly blue: BlueController;
    public readonly entaku: EntakuController;
    public readonly ballPhysics: BallPhysics;
    public readonly match: MatchController;

    public player1Score = 0;
    public player2Score = 0;
    public elapsedMs = 0;
    public bounceCount = 0;
    public currentBallSpeed = BALL_BASE_SPEED;
    public isServing = true;
    public serveInFlight = false;
    public isPaused = false;
    public isGameOver = false;
    public isSuddenDeath = false;
    public isCountdown = false;
    public countdownMode: 'serve' | 'resume' = 'serve';
    public countdownStart = -1;
    public nextServeDirection: 1 | -1 = 1;
    public lastServeDirection: 1 | -1 | null = null;
    public countdownText?: HeadlessGameObject;
    public countdownBg?: HeadlessGameObject;

    private readonly inputs: Record<1 | 2, PlayerNetInput> = {
        1: { up: false, down: false, receivedAt: 0 },
        2: { up: false, down: false, receivedAt: 0 },
    };
    private fxQueue: GameFxEvent[] = [];
    private sfxSeenThisTick = new Set<string>();
    private snapshotAccumMs = 0;
    private seq = 0;
    private lastScoreKey = '';
    private lastCountdownKey = '';
    private lastVelKey = '';
    private finishedEmitted = false;

    private get api(): GameScene { return this as unknown as GameScene; }

    constructor(private readonly cfg: ServerMatchConfig, private readonly cb: ServerMatchCallbacks) {
        this.matchType = cfg.matchType;
        this.paddleSkinP1 = cfg.paddleSkinP1;
        this.paddleSkinP2 = cfg.paddleSkinP2;
        this.tezukaPlayer = cfg.paddleSkinP1 === 'green' ? 1 : (cfg.paddleSkinP2 === 'green' ? 2 : null);
        this.icePlayer = cfg.paddleSkinP1 === 'cyan' ? 1 : (cfg.paddleSkinP2 === 'cyan' ? 2 : null);

        this.add = {
            image: (x, y, k) => new HeadlessGameObject(Number(x) || 0, Number(y) || 0, String(k ?? '')),
            graphics: () => new HeadlessGameObject(),
            rectangle: (x, y) => new HeadlessGameObject(Number(x) || 0, Number(y) || 0),
            text: (x, y, t) => new HeadlessGameObject(Number(x) || 0, Number(y) || 0).setText(String(t ?? '')),
            container: (x, y) => new HeadlessGameObject(Number(x) || 0, Number(y) || 0),
        };
        this.physics = {
            world: this.physicsWorld,
            add: {
                image: (x, y, k) => {
                    const obj = new HeadlessGameObject(x, y, k ?? '');
                    this.physicsWorld.registerBody(obj);
                    return obj;
                },
                collider: (a, b, onCollide) => this.physicsWorld.addCollider(a, b, () => onCollide()),
            },
        };

        this.leftPaddle = this.physics.add.image(PADDLE_MARGIN, GAME_HEIGHT / 2, 'neon-paddle-p1');
        this.leftPaddle.body!.setImmovable(true).setCollideWorldBounds(true).setAllowGravity(false);
        this.rightPaddle = this.physics.add.image(GAME_WIDTH - PADDLE_MARGIN, GAME_HEIGHT / 2, 'neon-paddle-p2');
        this.rightPaddle.body!.setImmovable(true).setCollideWorldBounds(true).setAllowGravity(false);

        this.ball = this.physics.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'neon-ball');
        this.ball.body!.setCircle(BALL_RADIUS, 10, 10).setBounce(1, 1).setAllowGravity(false).setMaxVelocity(BALL_MAX_SPEED * 1.2, BALL_MAX_SPEED * 1.2);

        this.hud.timer.setText(cfg.matchType === 'classic' ? '1:00' : '0:00');
        this.hud.status.setText('');

        this.randomWhiteManager = new RandomWhitePaddleManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.redAbilities = new RedAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.purpleAbilities = new PurpleAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.brownAbilities = new BrownAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.grayAbilities = new GrayAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.blackAbilities = new BlackAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.darkGreenAbilities = new DarkGreenAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.blueAbilities = new BlueAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.entakuAbilities = new EntakuShotManager('local', this.paddleSkinP1, this.paddleSkinP2);
        this.yellowAbilities = new YellowAbilitiesManager('local', this.paddleSkinP1, this.paddleSkinP2);

        this.tezukaZone = new TezukaZoneManager();
        this.iceAbilities = new IceAbilitiesManager();
        this.paddleKiAuraP1 = new PaddleKiAura(this.api, this.paddleSkinP1);
        this.paddleKiAuraP2 = new PaddleKiAura(this.api, this.paddleSkinP2);
        this.tezukaCyclone = new TezukaCycloneEffect(this.api);
        this.worldOfIce = new WorldOfIceEffect(this.api);
        this.tannhauserServe = new TannhauserServeEffect(this.api);
        this.spinServe = new SpinServeEffect(this.api);
        this.synchroClone = new SynchroCloneEffect(this.api);

        this.abilities = new AbilityController(this.api);
        this.ice = new IceController(this.api);
        this.tezuka = new TezukaController(this.api);
        this.yellow = new YellowController(this.api);
        this.red = new RedController(this.api);
        this.purple = new PurpleController(this.api);
        this.brown = new BrownController(this.api);
        this.gray = new GrayController(this.api);
        this.rai = new RaiController(this.api);
        this.kaFire = new KaFireEffect(this.api);
        this.fuWind = new FuWindEffect(this.api);
        this.hadoukyuAura = new HadoukyuAuraEffect(this.api);
        this.zeroShiki = new ZeroShikiController(this.api);
        this.darkGreen = new DarkGreenController(this.api);
        this.blue = new BlueController(this.api);
        this.entaku = new EntakuController(this.api);
        this.ballPhysics = new BallPhysics(this.api, this.abilities);
        this.match = new MatchController(this.api, this.ballPhysics, this.abilities, this.tezuka);

        this.tezukaZone.setEnabled(1, this.tezukaPlayer === 1);
        this.tezukaZone.setEnabled(2, this.tezukaPlayer === 2);
        this.iceAbilities.setEnabled(this.icePlayer !== null);

        this.physics.add.collider(this.ball, this.leftPaddle, () => this.ballPhysics.handlePaddleHit(this.leftPaddle as unknown as Phaser.Physics.Arcade.Image, 1));
        this.physics.add.collider(this.ball, this.rightPaddle, () => this.ballPhysics.handlePaddleHit(this.rightPaddle as unknown as Phaser.Physics.Arcade.Image, -1));
        this.yellow.bindBall(this.ball as unknown as Phaser.Physics.Arcade.Image, (impactY?: number) => this.ballPhysics.handleSynchroHit(impactY));

        this.match.startCountdown(Math.random() < 0.5 ? 1 : -1);
        this.flushSnapshotAndFx();
    }

    public setPlayerInput(player: 1 | 2, input: GuestInputPayload, now: number = Date.now()): void {
        const slot = this.inputs[player];
        slot.up = input.up;
        slot.down = input.down;
        if (typeof input.y === 'number' && Number.isFinite(input.y)) {
            slot.y = input.y;
            slot.receivedAt = now;
        }
        if (input.rai) {
            slot.y = undefined;
            this.triggerRaiTeleport(player);
        }
    }

    public setPaused(paused: boolean): void {
        if (this.isGameOver) return;
        if (paused) {
            this.isPaused = true;
            if (this.isCountdown) this.match.cancelCountdownOverlay();
            this.physicsWorld.pause();
            this.time.paused = true;
            this.tweens.pauseAll();
        } else {
            this.isPaused = false;
            if (this.match.hasPendingServeDelay()) this.match.startPendingServeCountdown();
            else if (this.isServing) this.match.resumeServeCountdown();
            else this.match.startResumeCountdown();
        }
        this.flushSnapshotAndFx();
    }

    public step(deltaMs: number, now: number = Date.now()): void {
        if (this.isGameOver) return;
        const delta = Math.min(50, Math.max(1, deltaMs));
        this.sfxSeenThisTick.clear();
        this.time.step(delta);

        if (this.isPaused) {
            this.maybeSendSnapshot(delta);
            return;
        }
        if (this.isCountdown) {
            this.match.updateCountdown(this.time.now);
            this.maybeSendSnapshot(delta);
            return;
        }

        this.match.updateClock(delta);
        if (this.isGameOver) {
            this.flushSnapshotAndFx();
            return;
        }

        this.updateSymmetricPaddles(delta, now);
        this.physicsWorld.step(delta);

        this.tezuka.updatePaddleVisuals(delta);
        this.ice.updateEffects(delta);
        this.brown.update(delta);
        this.gray.update(delta);
        this.rai.update(delta);
        this.darkGreen.update(delta);
        this.blue.update(delta);
        this.entaku.update(delta);
        this.yellow.updateEffects(delta);
        this.purple.updateHabu(delta);
        this.red.updateBloodshotVisual();
        if (!this.isGameOver) this.tezuka.updateTezukaEffects(delta);
        this.zeroShiki.update(delta);
        this.ballPhysics.updatePinkTrajectory(delta);
        this.ballPhysics.updateWalls();
        this.ballPhysics.checkForGoal();

        this.maybeSendSnapshot(delta);
    }

    private updateSymmetricPaddles(delta: number, now: number): void {
        const tNow = this.time.now;
        this.redAbilities.clearExpiredStun(tNow);
        const timeProgress = this.isSuddenDeath ? 1 : Math.min(1, Math.max(0, this.elapsedMs / MATCH_DURATION_MS));
        const baseRamp = 1 + ((PLAYER_MAX_SPEED / PLAYER_SPEED) - 1) * timeProgress;
        const wonderBoost = this.isPinkWonderCastleBoostActive();
        const frozenPlayer = this.iceAbilities.isFrozen() ? this.iceAbilities.getFrozenPlayer() : null;

        for (const p of [1, 2] as const) {
            const skin = p === 1 ? this.paddleSkinP1 : this.paddleSkinP2;
            const oppBlue = p === 1 ? 2 : 1;
            const paddle = p === 1 ? this.leftPaddle : this.rightPaddle;
            const raw = this.inputs[p];
            const invert = this.blue.shouldInvertOpponentControls() && this.blueAbilities.getBluePlayer() === oppBlue;
            const up = invert ? raw.down : raw.up;
            const down = invert ? raw.up : raw.down;
            const blocked = frozenPlayer === p || this.redAbilities.isStunned(p, tNow);
            const boost = baseRamp
                * (wonderBoost && skin === 'pink' ? 1.3 : 1)
                * (skin === 'red' && this.redAbilities.isEnabled() ? (1 + ABILITIES.RED.SPLIT_STEP_SPEED_BOOST) : 1)
                * (this.grayAbilities.isGrayPlayer(p) ? (1 + ABILITIES.GRAY.PADDLE_SPEED_BOOST) : 1)
                * (skin === 'gold' && this.entakuAbilities.isEntakuPlayer(p) ? (1 + ABILITIES.GOLD.PADDLE_SPEED_BOOST_STAR_BIBLE) : 1)
                * (this.darkGreenAbilities.isDarkGreenPlayer(p) ? (1 + ABILITIES.DARK_GREEN.PADDLE_SPEED_BOOST) : 1)
                * (this.blueAbilities.isBluePlayer(p) ? (1 + ABILITIES.BLUE.PADDLE_SPEED_BOOST) : 1)
                * this.blackAbilities.getKaWeakenMultiplier(p, tNow)
                * this.ballPhysics.getHadoukyuPaddleSpeedMultiplier(p)
                * this.redAbilities.getOpponentSlowMultiplier(p);
            const speed = blocked ? 0 : Math.min(PLAYER_MAX_SPEED, PLAYER_SPEED * boost);
            if (p === 1) this.currentP1Speed = speed;
            else this.currentP2Speed = speed;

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

    private triggerRaiTeleport(player: 1 | 2): void {
        if (this.isGameOver || this.isPaused || this.isCountdown) return;
        const paddle = player === 1 ? this.leftPaddle : this.rightPaddle;
        if (this.blackAbilities.isEnabled() && this.blackAbilities.isBlackPlayer(player)) {
            if (this.blackAbilities.consumeRaiUse()) {
                const fromY = paddle.y;
                this.rai.teleportRai((p) => this.blackAbilities.isBlackPlayer(p), player);
                this.emitOnlineFx({ type: 'rai_teleport', player, fromY, toY: paddle.y });
                this.blackAbilities.armRaiShot(this.time.now);
            }
            return;
        }
        if (this.randomWhiteManager.isWhitePlayer(player) && this.randomWhiteManager.canUseRai() && this.randomWhiteManager.consumeRaiUse()) {
            const fromY = paddle.y;
            this.abilities.suppressWhiteAbilityForRai();
            this.rai.teleportRai((p) => this.randomWhiteManager.isWhitePlayer(p), player);
            this.emitOnlineFx({ type: 'rai_teleport', player, fromY, toY: paddle.y });
            this.randomWhiteManager.armRaiShot();
        }
    }

    private queueSfx(key: string): void {
        if (this.sfxSeenThisTick.has(key)) return;
        this.sfxSeenThisTick.add(key);
        this.emitOnlineFx({ type: 'sfx', key });
    }

    public emitOnlineFx(event: GameFxEvent): void {
        if (event.type === 'sfx') {
            if (this.sfxSeenThisTick.has(event.key)) return;
            this.sfxSeenThisTick.add(event.key);
        }
        if (this.fxQueue.length >= 24) this.fxQueue.shift();
        this.fxQueue.push(event);
    }

    private maybeSendSnapshot(delta: number): void {
        const body = this.ball.body!;
        const scoreKey = `${this.player1Score}:${this.player2Score}:${this.isPaused ? 1 : 0}`;
        const cdKey = `${this.isCountdown ? 1 : 0}:${this.countdownText?.text ?? ''}`;
        const velKey = `${Math.sign(body.velocity.x)}:${Math.sign(body.velocity.y)}:${this.isServing ? 1 : 0}`;
        const urgent = scoreKey !== this.lastScoreKey || cdKey !== this.lastCountdownKey || velKey !== this.lastVelKey;
        const interval = (this.isPaused || this.isCountdown) ? IDLE_SNAPSHOT_INTERVAL_MS : SNAPSHOT_INTERVAL_MS;
        this.snapshotAccumMs += delta;
        if (urgent || this.snapshotAccumMs >= interval - 2) {
            this.snapshotAccumMs = 0;
            this.lastScoreKey = scoreKey;
            this.lastCountdownKey = cdKey;
            this.lastVelKey = velKey;
            this.flushSnapshotAndFx();
        } else if (this.fxQueue.length > 0) {
            this.cb.onFx(this.fxQueue.splice(0, 24));
        }
    }

    public flushSnapshotAndFx(): void {
        this.cb.onSnapshot(buildAuthoritativeSnapshot(this.api as unknown as GameScene & { currentP1Speed: number; currentP2Speed: number; isAudioSuppressed?: boolean }, ++this.seq));
        if (this.fxQueue.length > 0) this.cb.onFx(this.fxQueue.splice(0, 24));
    }

    public isPinkWonderCastleBoostActive(): boolean {
        const pinkActive = this.paddleSkinP1 === 'pink' || this.paddleSkinP2 === 'pink';
        return pinkActive && this.pinkWonderCastleActive && !this.ballPhysics.isOpponentWallBounceActive();
    }
    public getHadoukyuPaddleSpeedMultiplier(player: 1 | 2): number { return this.ballPhysics.getHadoukyuPaddleSpeedMultiplier(player); }
    public hasImprintedBallEffect(): boolean { return this.ballPhysics.hasImprintedBallEffect(); }
    public cancelImprintedBallEffects(): void { this.ballPhysics.cancelImprintedBallEffects(); }
    public pauseGame(): void { this.setPaused(true); }
    public resumeGame(): void { this.setPaused(false); }
    public resetPaddles(): void { this.ballPhysics.resetPaddles(); }
    public applyWhitePaddleAbility(ability: WhitePaddleAbility): void { this.abilities.applyWhitePaddleAbility(ability); }
    public updatePaddleVisuals(delta = 16): void { this.tezuka.updatePaddleVisuals(delta); }
    public startCountdown(dir: 1 | -1 = 1): void { this.match.startCountdown(dir); }
    public startResumeCountdown(): void { this.match.startResumeCountdown(); }
    public resumeServeCountdown(): void { this.match.resumeServeCountdown(); }
    public cancelCountdownOverlay(): void { this.match.cancelCountdownOverlay(); }
    public hasPendingServeDelay(): boolean { return this.match.hasPendingServeDelay(); }
    public startPendingServeCountdown(): void { this.match.startPendingServeCountdown(); }
    public getRemoteInput() { return { up: false, down: false, receivedAt: 0 }; }
    public clearRemoteInputY(): void {}
    public applyOnlinePauseState(): void {}
    public leaveOnlineRoom(): void {}
    public scorePoint(scorer: 1 | 2): void { this.match.scorePoint(scorer); }

    public finishGame(): void {
        if (this.finishedEmitted) return;
        this.finishedEmitted = true;
        this.isGameOver = true;
        this.ballPhysics.stopBall();
        this.hud.status.setText('GAME OVER');
        this.flushSnapshotAndFx();
        this.cb.onGameOver({
            mode: 'online',
            matchType: this.cfg.matchType,
            paddleSkinP1: this.cfg.paddleSkinP1,
            paddleSkinP2: this.cfg.paddleSkinP2,
            hostNickname: this.cfg.hostNickname,
            guestNickname: this.cfg.guestNickname,
            roomCode: this.cfg.roomCode,
            player1Score: this.player1Score,
            player2Score: this.player2Score,
            winner: this.player1Score >= this.player2Score ? 1 : 2,
            suddenDeath: this.isSuddenDeath,
        });
    }

    public destroy(): void {
        this.match.clearServeDelayTimer(); this.time.clear(); this.brown.destroy(); this.purple.destroy(); this.blue.destroy();
    }
}
