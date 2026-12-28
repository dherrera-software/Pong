import { PhaserMath } from '../utils/phaser-lite';
import { BALL_RADIUS, GAME_WIDTH } from '../config/gameplay';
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
    /** Conteo objetivo para la regeneración programada (6 celeste / 4 blanca). */
    private targetCrystalCount = ABILITIES.ICE.CRYSTAL_COUNT;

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
        this.targetCrystalCount = ABILITIES.ICE.CRYSTAL_COUNT;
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
        // Conservar cristales en cancha; ensureCrystals solo añade los faltantes.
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

    /** Reduce a la mitad el tiempo restante de congelación (se llama en rebote de pared). */
    public halveFreezeTimer(): void {
        if (this.state.freezeRemainingMs <= 0) return;
        this.state.freezeRemainingMs *= 0.5;
        if (this.state.freezeRemainingMs < 10) {
            this.state.freezeRemainingMs = 0;
            this.state.frozenPlayer = null;
        }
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
     * Genera cristales hasta completar `crystalCount` (por defecto CRYSTAL_COUNT),
     * evitando bola, paletas, paredes y otros cristales. Siempre deja exactamente
     * `crystalCount` en cancha: además poda el excedente (p. ej. al pasar de 7 a 4).
     * La paleta blanca usa ABILITIES.ICE.CRYSTAL_COUNT_WHITE; la celeste, 6.
     */
    public ensureCrystals(
        ballX: number,
        ballY: number,
        leftPaddleX: number,
        leftPaddleY: number,
        rightPaddleX: number,
        rightPaddleY: number,
        crystalCount: number = ABILITIES.ICE.CRYSTAL_COUNT
    ): void {
        this.targetCrystalCount = crystalCount;
        if (this.crystals.length > crystalCount) {
            this.crystals.length = crystalCount;
        }

        const {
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
        const baseMinX = Math.ceil(CRYSTAL_ZONE_X_MIN + CRYSTAL_RADIUS);
        const baseMaxX = Math.floor(CRYSTAL_ZONE_X_MAX - CRYSTAL_RADIUS);
        const baseMinY = Math.ceil(CRYSTAL_ZONE_Y_MIN + CRYSTAL_RADIUS);
        const baseMaxY = Math.floor(CRYSTAL_ZONE_Y_MAX - CRYSTAL_RADIUS);
        // Límites seguros absolutos dentro de la cancha.
        const safeMinX = Math.ceil(ABILITIES.ICE.CRYSTAL_MIN_DIST_WALLS + CRYSTAL_RADIUS);
        const safeMaxX = Math.floor(800 - ABILITIES.ICE.CRYSTAL_MIN_DIST_WALLS - CRYSTAL_RADIUS);
        const safeMinY = Math.ceil(ABILITIES.ICE.CRYSTAL_MIN_DIST_WALLS + CRYSTAL_RADIUS);
        const safeMaxY = Math.floor(600 - ABILITIES.ICE.CRYSTAL_MIN_DIST_WALLS - CRYSTAL_RADIUS);

        let attempts = 0;
        while (this.crystals.length < crystalCount) {
            attempts++;

            // Si la zona base se satura, se amplía gradualmente sin romper la distancia mínima entre cristales.
            const expand = attempts > 1200 ? Math.min(180, Math.floor((attempts - 1200) / 20)) : 0;
            const minX = Math.max(safeMinX, baseMinX - expand);
            const maxX = Math.min(safeMaxX, baseMaxX + expand);
            const minY = Math.max(safeMinY, baseMinY - expand);
            const maxY = Math.min(safeMaxY, baseMaxY + expand);

            const x = PhaserMath.Between(minX, maxX);
            const y = PhaserMath.Between(minY, maxY);

            const distBallReq = attempts <= 1500 ? CRYSTAL_MIN_DIST_BALL : 60;
            const distPaddleReq = attempts <= 1500 ? CRYSTAL_MIN_DIST_PADDLES : 60;
            // Regla estricta: distancia mínima entre cristales desde cualquier ángulo.
            const distBetweenReq = CRYSTAL_MIN_DIST_BETWEEN;

            const distToBall = Math.hypot(x - ballX, y - ballY);
            if (attempts <= 2500 && distToBall < distBallReq) continue;

            const distToP1 = Math.hypot(x - leftPaddleX, y - leftPaddleY);
            const distToP2 = Math.hypot(x - rightPaddleX, y - rightPaddleY);
            if (attempts <= 2500 && (distToP1 < distPaddleReq || distToP2 < distPaddleReq)) continue;

            let tooClose = false;
            for (const c of this.crystals) {
                if (Math.hypot(x - c.x, y - c.y) < distBetweenReq) {
                    tooClose = true;
                    break;
                }
            }
            if (tooClose) continue;

            this.crystals.push({
                x,
                y,
                rotation: Math.random() * Math.PI * 2,
                pulse: Math.random() * Math.PI * 2,
            });

            // Seguridad ante casos patológicos: no bloquear el juego.
            if (attempts > 6000) {
                break;
            }
        }

        // Fallback determinista: rellena en rejilla manteniendo la distancia mínima estricta.
        if (this.crystals.length < crystalCount) {
            const step = CRYSTAL_MIN_DIST_BETWEEN;
            for (let y = safeMinY; y <= safeMaxY && this.crystals.length < crystalCount; y += step) {
                for (let x = safeMinX; x <= safeMaxX && this.crystals.length < crystalCount; x += step) {
                    if (Math.hypot(x - ballX, y - ballY) < 60) continue;
                    if (Math.hypot(x - leftPaddleX, y - leftPaddleY) < 60) continue;
                    if (Math.hypot(x - rightPaddleX, y - rightPaddleY) < 60) continue;
                    let tooClose = false;
                    for (const c of this.crystals) {
                        if (Math.hypot(x - c.x, y - c.y) < CRYSTAL_MIN_DIST_BETWEEN) {
                            tooClose = true;
                            break;
                        }
                    }
                    if (tooClose) continue;
                    this.crystals.push({ x, y, rotation: Math.random() * Math.PI * 2, pulse: Math.random() * Math.PI * 2 });
                }
            }
        }

        console.log(`[Ice] ensureCrystals target=${crystalCount} final=${this.crystals.length}`);
    }

    /**
     * World of Ice: cada golpe del rival pasada la mitad rellena solo los
     * cristales faltantes, conservando posiciones y distancias mínimas actuales.
     */
    public ensureCrystalsOnRivalHit(
        player: 1 | 2,
        iceOwner: 1 | 2 | null,
        ballX: number,
        ballY: number,
        leftPaddleX: number,
        leftPaddleY: number,
        rightPaddleX: number,
        rightPaddleY: number,
        crystalCount: number
    ): void {
        if (!this.state.enabled) return;
        if (iceOwner === null || player === iceOwner) return;

        const pastHalfway = iceOwner === 1
            ? ballX >= GAME_WIDTH / 2
            : ballX <= GAME_WIDTH / 2;
        if (!pastHalfway) return;

        this.ensureCrystals(
            ballX,
            ballY,
            leftPaddleX,
            leftPaddleY,
            rightPaddleX,
            rightPaddleY,
            crystalCount
        );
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
     * Rompe TODOS los cristales y programa su regeneración tras el retraso configurado.
     */
    public shatterAllAndScheduleRespawn(): { x: number; y: number }[] {
        const brokenPositions = this.crystals.map(c => ({ x: c.x, y: c.y }));
        this.crystals = [];
        this.state.respawnTimerMs = ABILITIES.ICE.RESPAWN_DELAY_MS;
        return brokenPositions;
    }

    /**
     * Rompe TODOS los cristales sin programar reaparición.
     * Se usa al desactivar la habilidad oculta de la blanca.
     */
    public shatterAllWithoutRespawn(): { x: number; y: number }[] {
        const brokenPositions = this.crystals.map(c => ({ x: c.x, y: c.y }));
        this.crystals = [];
        this.state.respawnTimerMs = 0;
        return brokenPositions;
    }

    /**
     * Rompe únicamente el cristal indicado. No se regenera automáticamente.
     */
    public shatterSingleWithoutRespawn(index: number): { x: number; y: number } | null {
        if (index < 0 || index >= this.crystals.length) {
            return null;
        }
        const [removed] = this.crystals.splice(index, 1);
        return { x: removed.x, y: removed.y };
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

        if (this.state.respawnTimerMs > 0) {
            this.state.respawnTimerMs = Math.max(0, this.state.respawnTimerMs - delta);
            if (
                this.state.respawnTimerMs === 0 &&
                this.state.enabled &&
                ballX !== undefined && ballY !== undefined &&
                leftPaddleX !== undefined && leftPaddleY !== undefined &&
                rightPaddleX !== undefined && rightPaddleY !== undefined
            ) {
                this.ensureCrystals(ballX, ballY, leftPaddleX, leftPaddleY, rightPaddleX, rightPaddleY, this.targetCrystalCount);
            }
        }

        for (const c of this.crystals) {
            c.rotation += 0.002 * delta;
            c.pulse += 0.005 * delta;
        }
    }
}
