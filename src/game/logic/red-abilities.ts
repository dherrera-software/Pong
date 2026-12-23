import { ABILITIES } from '../config/abilities';
import type { GameMode, PaddleSkin } from '../types';

export interface RedAbilitiesState {
    enabled: boolean;
    redPlayer: 1 | 2 | null;
    /** Stacks de "Sangrado" (único debuff de Bloodshot, máx 3, -10% vel. por stack). */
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
        // Mantiene stacks de Sangrado entre rondas; limpia estado de vuelo.
        this.state.knuckleActive = false;
        this.state.knuckleOwner = null;
        this.state.knuckleServeShot = false;
        this.state.redShotInFlight = false;
        this.state.redShotOwner = null;
        this.state.redShotHitWall = false;
    }

    /** Punto anotado: conserva Sangrado; limpia estado de vuelo. */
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
     * Registra golpe directo al rival: añade directamente 1 stack de Sangrado (máx 3).
     * Retorna true si el rival queda con Sangrado activo.
     */
    public registerDirectHit(target: 1 | 2, _nowMs: number): boolean {
        this.state.bloodshotPermTarget = target;
        this.state.bloodshotPermStacks = Math.min(
            ABILITIES.RED.BLOODSHOT_PERM_MAX_STACKS,
            this.state.bloodshotPermStacks + 1
        );
        return this.state.bloodshotPermStacks > 0;
    }

    /** Rebote en pared de un tiro rojo: reduce los stacks de Sangrado en 1. */
    public resetBloodStacksByBounce(): void {
        if (this.state.bloodshotPermStacks <= 0) return;
        this.state.bloodshotPermStacks = Math.max(0, this.state.bloodshotPermStacks - 1);
        if (this.state.bloodshotPermStacks === 0) {
            this.state.bloodshotPermTarget = null;
        }
    }

    public getBloodshotStacks(): number { return 0; }
    public getBloodshotTarget(): 1 | 2 | null { return null; }
    public getBloodshotPermStacks(): number { return this.state.bloodshotPermStacks; }
    public getBloodshotPermTarget(): 1 | 2 | null { return this.state.bloodshotPermTarget; }

    public isStunned(_player: 1 | 2, _nowMs: number): boolean { return false; }
    public clearExpiredStun(_nowMs: number): void { /* sin stun */ }

    /** Multiplicador de velocidad para el rival según los stacks de Sangrado (-10% c/u). */
    public getOpponentSlowMultiplier(player: 1 | 2): number {
        if (!this.state.enabled) return 1;
        if (this.state.bloodshotPermTarget === player && this.state.bloodshotPermStacks > 0) {
            return Math.max(0.4, 1 - (this.state.bloodshotPermStacks * ABILITIES.RED.BLOODSHOT_PERM_SLOW_PER_STACK));
        }
        return 1;
    }

    public isRedShotDirectCandidate(): boolean {
        return this.state.redShotInFlight && !this.state.redShotHitWall;
    }
}
