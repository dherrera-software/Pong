import { Math as PhaserMath } from 'phaser';
import { BALL_RADIUS } from '../config/gameplay';
import { ABILITIES } from '../config/abilities';

export interface IceCrystal {
    x: number;
    y: number;
    rotation: number;
    pulse: number;
}

export interface IceAbilitiesState {
    enabled: boolean;
    freezeRemainingMs: number;
    /** Jugador congelado. Se guarda explícitamente para que no cambie si la bola toca otra paleta. */
    frozenPlayer: 1 | 2 | null;
    tannhauserServeActive: boolean;
    lastBallHitter: 1 | 2 | null;
    respawnTimerMs: number;
}

/**
 * Lógica pura de World of Ice y Tannhäuser Serve.
 * No toca renderizado ni física de paredes; solo estado y reglas.
 */
export class IceAbilitiesManager {
    private state: IceAbilitiesState;
    private crystals: IceCrystal[] = [];

    constructor() {
        this.resetStates();
    }

    public resetStates(): void {
        this.state = {
            enabled: false,
            freezeRemainingMs: 0,
            frozenPlayer: null,
            tannhauserServeActive: false,
            lastBallHitter: null,
            respawnTimerMs: 0,
        };
        this.crystals = [];
    }

    /**
     * Limpia estado transitorio entre rondas pero conserva `enabled`,
     * igual que hace TezukaZoneManager.resetRound con la Zone/Phantom.
     */
    public resetRound(): void {
        this.state.freezeRemainingMs = 0;
        this.state.frozenPlayer = null;
        this.state.tannhauserServeActive = false;
        this.state.lastBallHitter = null;
        this.state.respawnTimerMs = 0;
        this.crystals = [];
    }

    public toggle(): void {
        this.state.enabled = !this.state.enabled;
    }

    public setEnabled(enabled: boolean): void {
        this.state.enabled = enabled;
        if (!enabled) {
            this.state.freezeRemainingMs = 0;
            this.state.frozenPlayer = null;
            this.state.tannhauserServeActive = false;
            this.state.respawnTimerMs = 0;
            this.crystals = [];
        }
    }

    public isEnabled(): boolean {
        return this.state.enabled;
    }

    public setLastBallHitter(player: 1 | 2 | null): void {
        this.state.lastBallHitter = player;
    }

    public getLastBallHitter(): 1 | 2 | null {
        return this.state.lastBallHitter;
    }

    public isFrozen(): boolean {
        return this.state.freezeRemainingMs > 0;
    }

    public getFrozenPlayer(): 1 | 2 | null {
        return this.state.frozenPlayer;
    }

    public getFreezeRemaining(): number {
        return this.state.freezeRemainingMs;
    }

    /**
     * Congela al rival del jugador que rompió los cristales. El objetivo queda
     * fijo durante todo el efecto, aunque la bola vuelva a tocar otra paleta.
     */
    public freezeOpponent(hitter: 1 | 2, durationMs: number): void {
        this.state.frozenPlayer = hitter === 1 ? 2 : 1;
        this.state.freezeRemainingMs = durationMs;
    }

    public isTannhauserServeActive(): boolean {
        return this.state.tannhauserServeActive;
    }

    public beginServe(): void {
        this.state.tannhauserServeActive = true;
    }

    public endServe(): void {
        this.state.tannhauserServeActive = false;
    }

    /**
     * Cancela habilidades del jugador indicado (usado al congelar al rival).
     * Mantiene compatibilidad futura si P2 también usa habilidades.
     */
    public cancelForPlayer(_player: 1 | 2): void {
        this.state.enabled = false;
        this.state.freezeRemainingMs = 0;
        this.state.frozenPlayer = null;
        this.state.tannhauserServeActive = false;
        this.state.respawnTimerMs = 0;
        this.crystals = [];
    }

    public getCrystals(): IceCrystal[] {
        return this.crystals;
    }

    /**
     * Genera cristales hasta completar CRYSTAL_COUNT, evitando bola, paletas,
     * paredes y otros cristales. Siempre deja exactamente CRYSTAL_COUNT en cancha.
     */
    public ensureCrystals(
        ballX: number,
        ballY: number,
        leftPaddleX: number,
        leftPaddleY: number,
        rightPaddleX: number,
        rightPaddleY: number
    ): void {
        const {
            CRYSTAL_COUNT,
            CRYSTAL_RADIUS,
            CRYSTAL_MIN_DIST_BALL,
            CRYSTAL_MIN_DIST_PADDLES,
            CRYSTAL_MIN_DIST_BETWEEN,
            CRYSTAL_ZONE_X_MIN,
            CRYSTAL_ZONE_X_MAX,
            CRYSTAL_ZONE_Y_MIN,
            CRYSTAL_ZONE_Y_MAX,
        } = ABILITIES.ICE;

        // Zona central del campo: lejos de las paletas (bordes izquierdo/derecho)
        const minX = Math.ceil(CRYSTAL_ZONE_X_MIN + CRYSTAL_RADIUS);
        const maxX = Math.floor(CRYSTAL_ZONE_X_MAX - CRYSTAL_RADIUS);
        const minY = Math.ceil(CRYSTAL_ZONE_Y_MIN + CRYSTAL_RADIUS);
        const maxY = Math.floor(CRYSTAL_ZONE_Y_MAX - CRYSTAL_RADIUS);

        let attempts = 0;
        while (this.crystals.length < CRYSTAL_COUNT) {
            attempts++;
            const x = PhaserMath.Between(minX, maxX);
            const y = PhaserMath.Between(minY, maxY);

            // Relajar restricciones progresivamente si la zona está saturada para garantizar siempre CRYSTAL_COUNT (5)
            const distBallReq = attempts <= 900 ? CRYSTAL_MIN_DIST_BALL : 60;
            const distPaddleReq = attempts <= 900 ? CRYSTAL_MIN_DIST_PADDLES : 60;
            const distBetweenReq = attempts <= 300
                ? CRYSTAL_MIN_DIST_BETWEEN
                : (attempts <= 600 ? 60 : (attempts <= 900 ? 35 : 0));

            const distToBall = Math.hypot(x - ballX, y - ballY);
            if (attempts <= 1100 && distToBall < distBallReq) continue;

            const distToP1 = Math.hypot(x - leftPaddleX, y - leftPaddleY);
            const distToP2 = Math.hypot(x - rightPaddleX, y - rightPaddleY);
            if (attempts <= 1100 && (distToP1 < distPaddleReq || distToP2 < distPaddleReq)) continue;

            let tooClose = false;
            if (distBetweenReq > 0) {
                for (const c of this.crystals) {
                    if (Math.hypot(x - c.x, y - c.y) < distBetweenReq) {
                        tooClose = true;
                        break;
                    }
                }
            }
            if (tooClose) continue;

            this.crystals.push({
                x,
                y,
                rotation: Math.random() * Math.PI * 2,
                pulse: Math.random() * Math.PI * 2,
            });
        }
    }

    /**
     * Devuelve el índice del cristal tocado por la bola, o -1 si no hay colisión.
     */
    public findCrystalHit(ballX: number, ballY: number): number {
        const hitRadius = BALL_RADIUS + ABILITIES.ICE.CRYSTAL_RADIUS;
        for (let i = 0; i < this.crystals.length; i++) {
            const c = this.crystals[i];
            if (Math.hypot(ballX - c.x, ballY - c.y) < hitRadius) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Rompe TODOS los cristales simultáneamente al ser impactado uno de ellos.
     * Inicia un temporizador de 2 segundos (RESPAWN_DELAY_MS) antes de generar nuevos.
     * Retorna las coordenadas de todos los cristales destruidos para reproducir las animaciones de shatter.
     */
    public shatterAllAndScheduleRespawn(): { x: number; y: number }[] {
        const brokenPositions = this.crystals.map(c => ({ x: c.x, y: c.y }));
        this.crystals = [];
        this.state.respawnTimerMs = ABILITIES.ICE.RESPAWN_DELAY_MS;
        return brokenPositions;
    }

    /**
     * Rompe TODOS los cristales sin congelar y sin programar reaparición.
     * Se usa cuando la habilidad oculta World of Ice de la paleta blanca se
     * sustituye por otra; si vuelve a activarse, `ensureCrystals` los recrea.
     */
    public shatterAllWithoutRespawn(): { x: number; y: number }[] {
        const brokenPositions = this.crystals.map(c => ({ x: c.x, y: c.y }));
        this.crystals = [];
        this.state.respawnTimerMs = 0;
        return brokenPositions;
    }

    /**
     * Rompe únicamente el cristal en el índice indicado (sin regeneración automática).
     * Se usa cuando la pelota fue golpeada por el rival.
     */
    public shatterSingleWithoutRespawn(index: number): { x: number; y: number } | null {
        if (index < 0 || index >= this.crystals.length) {
            return null;
        }
        const [removed] = this.crystals.splice(index, 1);
        return { x: removed.x, y: removed.y };
    }

    public shatterAndRespawn(
        index: number,
        ballX: number,
        ballY: number,
        leftPaddleX: number,
        leftPaddleY: number,
        rightPaddleX: number,
        rightPaddleY: number
    ): void {
        this.crystals.splice(index, 1);
        this.ensureCrystals(ballX, ballY, leftPaddleX, leftPaddleY, rightPaddleX, rightPaddleY);
    }

    public tick(
        delta: number,
        ballX?: number,
        ballY?: number,
        leftPaddleX?: number,
        leftPaddleY?: number,
        rightPaddleX?: number,
        rightPaddleY?: number
    ): void {
        if (this.state.freezeRemainingMs > 0) {
            this.state.freezeRemainingMs = Math.max(0, this.state.freezeRemainingMs - delta);
            if (this.state.freezeRemainingMs === 0) {
                this.state.frozenPlayer = null;
            }
        }

        // Manejo del temporizador de reaparición (2 segundos tras romperse todos)
        if (this.state.respawnTimerMs > 0) {
            this.state.respawnTimerMs = Math.max(0, this.state.respawnTimerMs - delta);
            if (
                this.state.respawnTimerMs === 0 &&
                this.state.enabled &&
                ballX !== undefined &&
                ballY !== undefined &&
                leftPaddleX !== undefined &&
                leftPaddleY !== undefined &&
                rightPaddleX !== undefined &&
                rightPaddleY !== undefined
            ) {
                this.ensureCrystals(ballX, ballY, leftPaddleX, leftPaddleY, rightPaddleX, rightPaddleY);
            }
        }

        for (const c of this.crystals) {
            c.rotation += 0.002 * delta;
            c.pulse += 0.005 * delta;
        }
    }
}
