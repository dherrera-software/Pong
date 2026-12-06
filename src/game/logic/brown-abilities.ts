import type { GameMode, PaddleSkin } from '../types';

export interface BrownAbilitiesState {
    enabled: boolean;
    brownPlayer: 1 | 2 | null;
    // Disappearing Serve
    disappearingServeArmed: boolean;
    disappearingServeArmedOwner: 1 | 2 | null;
    disappearingServeActive: boolean;
    disappearingServeOwner: 1 | 2 | null;
    // Tsubame Gaeshi (Tannhauser-like wall slide, sin buff de velocidad)
    tsubameActive: boolean;
    tsubameOwner: 1 | 2 | null;
    // Hakugei
    hakugeiActive: boolean;
    hakugeiOwner: 1 | 2 | null;
    hakugeiPhase: 'none' | 'curve_to_wall' | 'to_opposite_wall' | 'return';
    hakugeiTargetWall: 1 | -1 | 0;
    hakugeiReturnVySign: 1 | -1;
}

/** Estado puro de habilidades de la paleta marrón. */
export class BrownAbilitiesManager {
    private state: BrownAbilitiesState = this.createInitial();

    private createInitial(): BrownAbilitiesState {
        return {
            enabled: false,
            brownPlayer: null,
            disappearingServeArmed: false,
            disappearingServeArmedOwner: null,
            disappearingServeActive: false,
            disappearingServeOwner: null,
            tsubameActive: false,
            tsubameOwner: null,
            hakugeiActive: false,
            hakugeiOwner: null,
            hakugeiPhase: 'none',
            hakugeiTargetWall: 0,
            hakugeiReturnVySign: 1,
        };
    }

    public resetStates(): void { this.state = this.createInitial(); }

    public resetRound(): void {
        this.state.disappearingServeArmed = false;
        this.state.disappearingServeArmedOwner = null;
        this.state.disappearingServeActive = false;
        this.state.disappearingServeOwner = null;
        this.state.tsubameActive = false;
        this.state.tsubameOwner = null;
        this.state.hakugeiActive = false;
        this.state.hakugeiOwner = null;
        this.state.hakugeiPhase = 'none';
        this.state.hakugeiTargetWall = 0;
        this.state.hakugeiReturnVySign = 1;
    }

    public onPointScored(): void { this.resetRound(); }

    constructor(mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin) {
        if (mode === 'local') {
            if (skinP1 === 'brown') this.setEnabled(true, 1);
            else if (skinP2 === 'brown') this.setEnabled(true, 2);
        }
    }

    public setEnabled(enabled: boolean, player: 1 | 2 | null = null): void {
        this.state.enabled = enabled;
        this.state.brownPlayer = enabled ? player : null;
        if (!enabled) this.resetRound();
    }

    public isEnabled(): boolean { return this.state.enabled; }
    public getBrownPlayer(): 1 | 2 | null { return this.state.brownPlayer; }
    public isBrownPlayer(player: 1 | 2 | null): boolean {
        return player !== null && this.state.enabled && this.state.brownPlayer === player;
    }

    public hasAnyActiveEffect(): boolean {
        return this.state.disappearingServeActive || this.state.tsubameActive || this.state.hakugeiActive;
    }

    // --- Disappearing Serve ---
    /**
     * Arma el saque invisible en el golpe de saque del jugador marrón. La
     * invisibilidad real no empieza hasta que su pelota cruza la línea central.
     */
    public armDisappearingServe(owner: 1 | 2): void {
        if (this.hasAnyActiveEffect()) return;
        this.state.disappearingServeArmed = true;
        this.state.disappearingServeArmedOwner = owner;
    }
    public disarmDisappearingServe(): void {
        this.state.disappearingServeArmed = false;
        this.state.disappearingServeArmedOwner = null;
    }
    public isDisappearingServeArmed(): boolean { return this.state.disappearingServeArmed; }
    public getDisappearingServeArmedOwner(): 1 | 2 | null { return this.state.disappearingServeArmedOwner; }

    public beginDisappearingServe(owner: 1 | 2): boolean {
        if (this.hasAnyActiveEffect()) return false;
        this.state.disappearingServeActive = true;
        this.state.disappearingServeOwner = owner;
        return true;
    }
    public endDisappearingServe(): void {
        this.state.disappearingServeActive = false;
        this.state.disappearingServeOwner = null;
    }
    public isDisappearingServeActive(): boolean { return this.state.disappearingServeActive; }
    public getDisappearingServeOwner(): 1 | 2 | null { return this.state.disappearingServeOwner; }

    // --- Tsubame Gaeshi ---
    public beginTsubame(owner: 1 | 2): boolean {
        if (this.hasAnyActiveEffect()) return false;
        this.state.tsubameActive = true;
        this.state.tsubameOwner = owner;
        return true;
    }
    public endTsubame(): void {
        this.state.tsubameActive = false;
        this.state.tsubameOwner = null;
    }
    public isTsubameActive(): boolean { return this.state.tsubameActive; }
    public getTsubameOwner(): 1 | 2 | null { return this.state.tsubameOwner; }

    // --- Hakugei ---
    public beginHakugei(owner: 1 | 2, targetWall: 1 | -1, returnVySign: 1 | -1): boolean {
        if (this.hasAnyActiveEffect()) return false;
        this.state.hakugeiActive = true;
        this.state.hakugeiOwner = owner;
        this.state.hakugeiPhase = 'curve_to_wall';
        this.state.hakugeiTargetWall = targetWall;
        this.state.hakugeiReturnVySign = returnVySign;
        return true;
    }
    public setHakugeiPhase(phase: BrownAbilitiesState['hakugeiPhase']): void { this.state.hakugeiPhase = phase; }
    public getHakugeiPhase(): BrownAbilitiesState['hakugeiPhase'] { return this.state.hakugeiPhase; }
    public setHakugeiTargetWall(targetWall: 1 | -1): void { this.state.hakugeiTargetWall = targetWall; }
    public getHakugeiTargetWall(): 1 | -1 | 0 { return this.state.hakugeiTargetWall; }
    public getHakugeiReturnVySign(): 1 | -1 { return this.state.hakugeiReturnVySign; }
    public isHakugeiActive(): boolean { return this.state.hakugeiActive; }
    public getHakugeiOwner(): 1 | 2 | null { return this.state.hakugeiOwner; }
    public endHakugei(): void {
        this.state.hakugeiActive = false;
        this.state.hakugeiOwner = null;
        this.state.hakugeiPhase = 'none';
        this.state.hakugeiTargetWall = 0;
        this.state.hakugeiReturnVySign = 1;
    }
}
