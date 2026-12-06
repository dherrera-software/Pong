import type { GameMode, PaddleSkin } from '../types';

export interface PurpleAbilitiesState {
    enabled: boolean;
    purplePlayer: 1 | 2 | null;
    // Habu
    habuArmed: boolean;
    habuActive: boolean;
    habuOwner: 1 | 2 | null;
    habuPhase: number;
    habuBaseVx: number;
    habuBaseVy: number;
    habuBaseSpeed: number;
    shotInFlight: boolean;
    shotOwner: 1 | 2 | null;
    // Shukuchiho
    shukuchihoReady: boolean;
    shukuchihoDir: -1 | 0 | 1;
    shukuchihoCancelled: boolean;
    // Big Bang
    bigBangActive: boolean;
    bigBangOwner: 1 | 2 | null;
}

/** Estado puro de habilidades de la paleta morada. */
export class PurpleAbilitiesManager {
    private state: PurpleAbilitiesState = this.createInitial();

    constructor(mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin) {
        if (mode === 'local') {
            if (skinP1 === 'purple') {
                this.setEnabled(true, 1);
            } else if (skinP2 === 'purple') {
                this.setEnabled(true, 2);
            }
        }
    }

    private createInitial(): PurpleAbilitiesState {
        return {
            enabled: false,
            purplePlayer: null,
            habuArmed: false,
            habuActive: false,
            habuOwner: null,
            habuPhase: 0,
            habuBaseVx: 0,
            habuBaseVy: 0,
            habuBaseSpeed: 0,
            shotInFlight: false,
            shotOwner: null,
            shukuchihoReady: false,
            shukuchihoDir: 0,
            shukuchihoCancelled: false,
            bigBangActive: false,
            bigBangOwner: null,
        };
    }

    public resetStates(): void { this.state = this.createInitial(); }

    public resetRound(): void {
        this.state.habuArmed = false;
        this.state.habuActive = false;
        this.state.habuOwner = null;
        this.state.habuPhase = 0;
        this.state.habuBaseVx = 0;
        this.state.habuBaseVy = 0;
        this.state.habuBaseSpeed = 0;
        this.state.shotInFlight = false;
        this.state.shotOwner = null;
        this.state.shukuchihoReady = false;
        this.state.shukuchihoDir = 0;
        this.state.shukuchihoCancelled = false;
        this.state.bigBangActive = false;
        this.state.bigBangOwner = null;
    }

    public onPointScored(): void { this.resetRound(); }

    public setEnabled(enabled: boolean, player: 1 | 2 | null = null): void {
        this.state.enabled = enabled;
        this.state.purplePlayer = enabled ? player : null;
        if (!enabled) this.resetRound();
    }

    public isEnabled(): boolean { return this.state.enabled; }
    public getPurplePlayer(): 1 | 2 | null { return this.state.purplePlayer; }

    public beginShot(owner: 1 | 2, armHabu: boolean): void {
        this.state.shotInFlight = true;
        this.state.shotOwner = owner;
        this.state.habuArmed = armHabu;
        this.state.habuActive = false;
        this.state.habuOwner = armHabu ? owner : null;
        this.state.habuPhase = 0;
        this.state.habuBaseVx = 0;
        this.state.habuBaseVy = 0;
        this.state.habuBaseSpeed = 0;
    }

    public endShot(): void {
        this.state.shotInFlight = false;
        this.state.shotOwner = null;
        this.state.habuArmed = false;
        this.state.habuActive = false;
        this.state.habuOwner = null;
        this.state.habuPhase = 0;
        this.state.habuBaseVx = 0;
        this.state.habuBaseVy = 0;
        this.state.habuBaseSpeed = 0;
    }

    public endHabu(): void {
        this.state.habuArmed = false;
        this.state.habuActive = false;
        this.state.habuOwner = null;
        this.state.habuPhase = 0;
        this.state.habuBaseVx = 0;
        this.state.habuBaseVy = 0;
        this.state.habuBaseSpeed = 0;
    }

    public isHabuArmed(): boolean { return this.state.habuArmed; }
    public isHabuActive(): boolean { return this.state.habuActive; }
    public activateHabu(): void {
        if (!this.state.habuArmed) return;
        this.state.habuArmed = false;
        this.state.habuActive = true;
        this.state.habuPhase = 0;
    }
    public getShotOwner(): 1 | 2 | null { return this.state.shotOwner; }
    public addHabuPhase(radians: number): number {
        this.state.habuPhase += radians;
        return this.state.habuPhase;
    }
    public setHabuBase(vx: number, vy: number): void {
        this.state.habuBaseVx = vx;
        this.state.habuBaseVy = vy;
        this.state.habuBaseSpeed = Math.max(1, Math.hypot(vx, vy));
    }
    public getHabuBase(): { vx: number; vy: number; speed: number } {
        return { vx: this.state.habuBaseVx, vy: this.state.habuBaseVy, speed: this.state.habuBaseSpeed };
    }

    // --- Shukuchiho ---
    /** Se habilita cuando el adversario devuelve la pelota. */
    public enableShukuchiho(): void {
        this.state.shukuchihoReady = true;
        this.state.shukuchihoDir = 0;
        this.state.shukuchihoCancelled = false;
    }
    public isShukuchihoReady(): boolean { return this.state.enabled && this.state.shukuchihoReady && !this.state.shukuchihoCancelled; }
    public getShukuchihoDir(): -1 | 0 | 1 { return this.state.shukuchihoDir; }
    public setShukuchihoDir(dir: -1 | 0 | 1): void { this.state.shukuchihoDir = dir; }
    public cancelShukuchiho(): void { this.state.shukuchihoCancelled = true; this.state.shukuchihoDir = 0; }
    public consumeShukuchiho(): void { this.state.shukuchihoReady = false; this.state.shukuchihoDir = 0; this.state.shukuchihoCancelled = false; }

    // --- Big Bang ---
    public beginBigBang(owner: 1 | 2): void { this.state.bigBangActive = true; this.state.bigBangOwner = owner; }
    public endBigBang(): void { this.state.bigBangActive = false; this.state.bigBangOwner = null; }
    public isBigBangActive(): boolean { return this.state.bigBangActive; }
    public getBigBangOwner(): 1 | 2 | null { return this.state.bigBangOwner; }
}
