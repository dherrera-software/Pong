import { ABILITIES } from '../config/abilities';
import type { GameMode, PaddleSkin } from '../types';

export interface RedAbilitiesState {
    enabled: boolean;
    redPlayer: 1 | 2 | null;
    /** Stacks de "Sangre" (temporales, se ganan con golpes directos). */
    bloodshotStacks: number;
    /** Jugador afectado por Bloodshot (el rival del rojo). */
    bloodshotTarget: 1 | 2 | null;
    /** Stacks de "Sangrado" (permanentes en el partido, máx 3). */
    bloodshotPermStacks: number;
    bloodshotPermTarget: 1 | 2 | null;
    knuckleActive: boolean;
    knuckleOwner: 1 | 2 | null;
    /** Este tiro fue un Knuckle Serve (saque). */
    knuckleServeShot: boolean;
    /** Vuelo actual tras golpe rojo: true hasta que toca paleta/punto/reset. */
    redShotInFlight: boolean;
    redShotOwner: 1 | 2 | null;
    /** El golpe rojo actual tocó pared. */
    redShotHitWall: boolean;
    /** Phantom Ball ya se usó en este tiro (se resetea cuando rival devuelve). */
    phantomUsedThisShot: boolean;
}

/** Estado puro de habilidades de la paleta roja. */
export class RedAbilitiesManager {
    private state: RedAbilitiesState = this.createInitialState();

    constructor(mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin) {
        if (mode === 'local') {
            if (skinP1 === 'red') {
                this.setEnabled(true, 1);
            } else if (skinP2 === 'red') {
                this.setEnabled(true, 2);
            }
        }
    }

    private createInitialState(): RedAbilitiesState {
        return {
            enabled: false,
            redPlayer: null,
            bloodshotStacks: 0,
            bloodshotTarget: null,
            bloodshotPermStacks: 0,
            bloodshotPermTarget: null,
            knuckleActive: false,
            knuckleOwner: null,
            knuckleServeShot: false,
            redShotInFlight: false,
            redShotOwner: null,
            redShotHitWall: false,
            phantomUsedThisShot: false
        };
    }

    public resetStates(): void { this.state = this.createInitialState(); }

    public resetRound(): void {
        // Mantiene Sangre y Sangrado según reglas; limpia estado de vuelo.
        this.state.knuckleActive = false;
        this.state.knuckleOwner = null;
        this.state.knuckleServeShot = false;
        this.state.redShotInFlight = false;
        this.state.redShotOwner = null;
        this.state.redShotHitWall = false;
    }

    /** Punto anotado: no reinicia Sangre/Sangrado (Sangrado es permanente en el partido). */
    public onPointScored(_scorer: 1 | 2): void {
        this.state.knuckleActive = false;
        this.state.knuckleOwner = null;
        this.state.redShotInFlight = false;
        this.state.redShotOwner = null;
        this.state.redShotHitWall = false;
        this.state.phantomUsedThisShot = false;
    }

    public setEnabled(enabled: boolean, player: 1 | 2 | null = null): void {
        this.state.enabled = enabled;
        this.state.redPlayer = enabled ? player : null;
        if (!enabled) this.resetRound();
    }

    public isEnabled(): boolean { return this.state.enabled; }
    public getRedPlayer(): 1 | 2 | null { return this.state.redPlayer; }
    public isRedPlayer(player: 1 | 2 | null): boolean { return player !== null && player === this.state.redPlayer; }

    public beginKnuckleServe(owner: 1 | 2): void {
        this.state.knuckleActive = true;
        this.state.knuckleOwner = owner;
        this.state.knuckleServeShot = true;
    }
    public endKnuckleServe(): void { this.state.knuckleActive = false; this.state.knuckleOwner = null; }
    public isKnuckleServeShot(): boolean { return this.state.knuckleServeShot; }
    public isKnuckleActive(): boolean { return this.state.knuckleActive; }
    public getKnuckleOwner(): 1 | 2 | null { return this.state.knuckleOwner; }

    public beginRedShot(owner: 1 | 2): void {
        this.state.redShotInFlight = true;
        this.state.redShotOwner = owner;
        this.state.redShotHitWall = false;
        this.state.phantomUsedThisShot = false;
    }
    public endRedShot(): void {
        this.state.redShotInFlight = false;
        this.state.redShotOwner = null;
        this.state.redShotHitWall = false;
        this.state.phantomUsedThisShot = false;
        this.state.knuckleServeShot = false;
    }

    public markRedShotWallBounce(): void { this.state.redShotHitWall = true; }
    public canUsePhantom(): boolean { return this.state.redShotInFlight && !this.state.phantomUsedThisShot; }
    public markPhantomUsed(): void { this.state.phantomUsedThisShot = true; }
    public didRedShotHitWall(): boolean { return this.state.redShotHitWall; }
    public isRedShotInFlight(): boolean { return this.state.redShotInFlight; }
    public getRedShotOwner(): 1 | 2 | null { return this.state.redShotOwner; }

    /**
     * Registra golpe directo al rival (sin rebote de pared).
     * - Si ya hay 3 stacks de Sangre, un golpe directo consume Sangre (0) y añade 1 stack de Sangrado (máx 3).
     * - Si no, agrega 1 stack de Sangre.
     * Retorna true si se activó un stack de Sangrado.
     */
    public registerDirectHit(target: 1 | 2, _nowMs: number): boolean {
        if (this.state.bloodshotStacks >= ABILITIES.RED.BLOODSHOT_MAX_STACKS) {
            this.state.bloodshotStacks = 0;
            this.state.bloodshotTarget = null;
            this.state.bloodshotPermTarget = target;
            this.state.bloodshotPermStacks = Math.min(
                ABILITIES.RED.BLOODSHOT_PERM_MAX_STACKS,
                this.state.bloodshotPermStacks + 1
            );
            return true;
        }

        this.state.bloodshotTarget = target;
        this.state.bloodshotStacks = Math.min(ABILITIES.RED.BLOODSHOT_MAX_STACKS, this.state.bloodshotStacks + 1);
        return false;
    }

    /** Rebote en pared: reinicia stacks de Sangre (única forma de reiniciarlos). */
    public resetBloodStacksByBounce(): void {
        this.state.bloodshotStacks = 0;
        this.state.bloodshotTarget = null;
    }

    public getBloodshotStacks(): number { return this.state.bloodshotStacks; }
    public getBloodshotTarget(): 1 | 2 | null { return this.state.bloodshotTarget; }
    public getBloodshotPermStacks(): number { return this.state.bloodshotPermStacks; }
    public getBloodshotPermTarget(): 1 | 2 | null { return this.state.bloodshotPermTarget; }

    public isStunned(_player: 1 | 2, _nowMs: number): boolean { return false; }
    public clearExpiredStun(_nowMs: number): void { /* sin stun */ }

    /** Multiplicador de velocidad para el rival (stacks temporales + Sangrado permanente). */
    public getOpponentSlowMultiplier(player: 1 | 2): number {
        if (!this.state.enabled) return 1;
        let mult = 1;
        if (this.state.bloodshotTarget === player && this.state.bloodshotStacks > 0) {
            mult *= Math.max(0.4, 1 - (this.state.bloodshotStacks * ABILITIES.RED.BLOODSHOT_SLOW_PER_STACK));
        }
        if (this.state.bloodshotPermTarget === player && this.state.bloodshotPermStacks > 0) {
            mult *= Math.max(0.4, 1 - (this.state.bloodshotPermStacks * ABILITIES.RED.BLOODSHOT_PERM_SLOW_PER_STACK));
        }
        return mult;
    }

    public isRedShotDirectCandidate(): boolean {
        return this.state.redShotInFlight && !this.state.redShotHitWall;
    }
}
