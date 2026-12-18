import { ABILITIES } from '../config/abilities';
import type { GameMode, PaddleSkin } from '../types';

export interface BlackAbilitiesState {
    enabled: boolean;
    blackPlayer: 1 | 2 | null;
    /** Ka: jugador debilitado por el último tiro Ka (el rival de la negra). */
    kaWeakenedPlayer: 1 | 2 | null;
    /** Ka: timestamp hasta cuando dura el debilitamiento. */
    kaWeakenedUntil: number;
    /** Ka: tiro ígneo activo mientras la bola viaja tras un golpe Ka. */
    kaShotActive: boolean;
    /** Ka: signo alternado del angulo (+1/-1) para dificultar la lectura. */
    kaAngleSign: 1 | -1;
    /** Rai: dirección del último toque detectado. */
    raiLastTapDir: -1 | 1 | null;
    /** Rai: timestamp del último toque detectado. */
    raiLastTapTime: number;
    /** Rai: ventana activa para disparar el tiro potenciado tras teletransportarse. */
    raiShotArmedUntil: number;
    /** Rai Shot activo: la bola viaja con efecto de rayo tras el golpe. */
    raiShotActive: boolean;
    /** Dueño del Rai Shot activo. */
    raiShotOwner: 1 | 2 | null;
    /** Rai: usos restantes en el partido. */
    raiUsesRemaining: number;
}

/**
 * Estado puro de habilidades de la paleta negra:
 * - Fu: saque con +30% de velocidad (se aplica en BallPhysics.serveBall).
 * - Ka: tiro con +20% de velocidad y debilita los efectos del oponente
 *   (su potencia baja un porcentaje durante una ventana de tiempo).
 * - Rai: doble toque flecha izquierda/derecha teletransporta la paleta
 *   a dicho lado con un efecto visual de rayo.
 *
 * El manager no toca la escena ni la física: solo guarda habilitación y estado.
 */
export class BlackAbilitiesManager {
    private state: BlackAbilitiesState = this.createInitial();

    constructor(mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin) {
        if (mode === 'local') {
            if (skinP1 === 'black') {
                this.setEnabled(true, 1);
            } else if (skinP2 === 'black') {
                this.setEnabled(true, 2);
            }
        } else if (mode === 'cpu') {
            // En 1 Player, si P1 eligió negro como skin secreto, se habilita.
            if (skinP1 === 'black') {
                this.setEnabled(true, 1);
            }
        }
    }

    private createInitial(): BlackAbilitiesState {
        return {
            enabled: false,
            blackPlayer: null,
            kaWeakenedPlayer: null,
            kaWeakenedUntil: 0,
            kaShotActive: false,
            kaAngleSign: 1,
            raiLastTapDir: null,
            raiLastTapTime: 0,
            raiShotArmedUntil: 0,
            raiShotActive: false,
            raiShotOwner: null,
            raiUsesRemaining: ABILITIES.BLACK.RAI_MAX_USES
        };
    }

    public resetStates(): void { this.state = this.createInitial(); }

    public resetRound(): void {
        this.state.kaWeakenedPlayer = null;
        this.state.kaWeakenedUntil = 0;
        this.state.kaShotActive = false;
        this.state.raiLastTapDir = null;
        this.state.raiLastTapTime = 0;
        this.state.raiShotArmedUntil = 0;
        this.state.raiShotActive = false;
        this.state.raiShotOwner = null;
    }

    public onPointScored(): void { this.resetRound(); }

    public setEnabled(enabled: boolean, player: 1 | 2 | null = null): void {
        this.state.enabled = enabled;
        this.state.blackPlayer = enabled ? player : null;
        if (!enabled) this.resetRound();
    }

    public isEnabled(): boolean { return this.state.enabled; }
    public getBlackPlayer(): 1 | 2 | null { return this.state.blackPlayer; }
    public isBlackPlayer(player: 1 | 2 | null): boolean {
        return player !== null && this.state.enabled && this.state.blackPlayer === player;
    }

    // ── Fu ──────────────────────────────────────────────────────────
    /** Saque con +30% de velocidad. La aplicación está en BallPhysics.serveBall. */
    public getFuServeBoost(): number {
        return ABILITIES.BLACK.FU_SERVE_SPEED_BOOST;
    }

    // ── Ka ──────────────────────────────────────────────────────────
    /** Tiro con +20% de velocidad. La aplicación está en BallPhysics.handlePaddleHit. */
    public getKaShotBoost(): number {
        return ABILITIES.BLACK.KA_SHOT_SPEED_BOOST;
    }

    /**
     * Marca al jugador objetivo (rival de la negra) como debilitado.
     * Mientras está debilitado, sus efectos salen con menor potencia.
     */
    public beginKaWeaken(targetPlayer: 1 | 2, nowMs: number): void {
        this.state.kaWeakenedPlayer = targetPlayer;
        this.state.kaWeakenedUntil = nowMs + ABILITIES.BLACK.KA_WEAKEN_DURATION_MS;
    }

    public endKaWeaken(): void {
        this.state.kaWeakenedPlayer = null;
        this.state.kaWeakenedUntil = 0;
    }

    public beginKaShot(): void {
        this.state.kaShotActive = true;
    }

    public endKaShot(): void {
        this.state.kaShotActive = false;
    }

    public isKaShotActive(): boolean {
        return this.state.enabled && this.state.kaShotActive;
    }

    /** Devuelve el signo actual del angulo Ka y lo alterna para el siguiente disparo. */
    public consumeKaAngleSign(): 1 | -1 {
        const sign = this.state.kaAngleSign;
        this.state.kaAngleSign = sign === 1 ? -1 : 1;
        return sign;
    }

    public isKaWeakened(player: 1 | 2, nowMs: number): boolean {
        return this.state.enabled
            && this.state.kaWeakenedPlayer === player
            && nowMs < this.state.kaWeakenedUntil;
    }

    /**
     * Multiplicador de potencia para un jugador debilitado (por defecto 1).
     * Se aplica a velocidad de tiro y velocidad de paleta.
     */
    public getKaWeakenMultiplier(player: 1 | 2, nowMs: number): number {
        if (this.isKaWeakened(player, nowMs)) {
            return 1 - ABILITIES.BLACK.KA_WEAKEN_POWER_REDUCTION;
        }
        return 1;
    }

    // ── Rai ─────────────────────────────────────────────────────────
    /**
     * Registra un toque de flecha para Rai.
     * Retorna true si se detectó doble toque (ventana de tiempo).
     */
    public registerRaiTap(dir: -1 | 1, nowMs: number): boolean {
        const { raiLastTapDir, raiLastTapTime } = this.state;
        const windowMs = ABILITIES.BLACK.RAI_DOUBLE_TAP_WINDOW_MS;

        if (raiLastTapDir === dir && nowMs - raiLastTapTime <= windowMs) {
            this.state.raiLastTapDir = null;
            this.state.raiLastTapTime = 0;
            return true;
        }

        this.state.raiLastTapDir = dir;
        this.state.raiLastTapTime = nowMs;
        return false;
    }

    public cancelRaiTap(): void {
        this.state.raiLastTapDir = null;
        this.state.raiLastTapTime = 0;
    }

    public getRaiUsesRemaining(): number {
        return this.state.raiUsesRemaining;
    }

    public canUseRai(): boolean {
        return this.state.enabled && this.state.raiUsesRemaining > 0;
    }

    /** Consume un uso de Rai. Devuelve true si se pudo consumir. */
    public consumeRaiUse(): boolean {
        if (!this.canUseRai()) return false;
        this.state.raiUsesRemaining -= 1;
        return true;
    }

    /** Arma el tiro potenciado de Rai tras teletransportarse. */
    public armRaiShot(_nowMs: number): void {
        // Sin límite de tiempo: se cancela solo si el rival toca la bola antes.
        this.state.raiShotArmedUntil = Number.POSITIVE_INFINITY;
    }

    /** Consume el tiro potenciado de Rai si está activo. */
    public consumeRaiShot(_nowMs: number): boolean {
        if (this.state.enabled && this.state.raiShotArmedUntil > 0) {
            this.state.raiShotArmedUntil = 0;
            return true;
        }
        return false;
    }

    public isRaiShotArmed(_nowMs: number): boolean {
        return this.state.enabled && this.state.raiShotArmedUntil > 0;
    }

    /** Cancela el tiro potenciado de Rai (por ejemplo si el rival toca la bola antes). */
    public cancelRaiShot(): void {
        this.state.raiShotArmedUntil = 0;
    }

    public beginRaiShot(owner: 1 | 2): void {
        this.state.raiShotActive = true;
        this.state.raiShotOwner = owner;
    }

    public endRaiShot(): void {
        this.state.raiShotActive = false;
        this.state.raiShotOwner = null;
    }

    public isRaiShotActive(): boolean {
        return this.state.enabled && this.state.raiShotActive;
    }

    public getRaiShotOwner(): 1 | 2 | null {
        return this.state.raiShotOwner;
    }
}
