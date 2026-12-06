import type { GameMode, PaddleSkin } from '../types';

export interface EntakuShotState {
    enabled: boolean;
    entakuPlayer: 1 | 2 | null;
    entakuArmed: boolean;
    entakuActive: boolean;
    entakuOwner: 1 | 2 | null;
    entakuPhase: number;
    entakuBaseVx: number;
    entakuBaseVy: number;
    entakuBaseSpeed: number;
}

const INITIAL_STATE: EntakuShotState = {
    enabled: false,
    entakuPlayer: null,
    entakuArmed: false,
    entakuActive: false,
    entakuOwner: null,
    entakuPhase: 0,
    entakuBaseVx: 0,
    entakuBaseVy: 0,
    entakuBaseSpeed: 0,
};

/** Estado puro de la paleta dorada: Star Bible + Entaku Shot. */
export class EntakuShotManager
{
    private state: EntakuShotState;

    constructor(mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin) {
        this.state = { ...INITIAL_STATE };
        if (mode === 'local') {
            if (skinP1 === 'gold') this.setEnabled(true, 1);
            else if (skinP2 === 'gold') this.setEnabled(true, 2);
        }
    }

    public setEnabled(enabled: boolean, player: 1 | 2 | null = null): void {
        this.state.enabled = enabled;
        this.state.entakuPlayer = enabled ? player : null;
        if (!enabled) this.resetRound();
    }

    public isEnabled(): boolean { return this.state.enabled; }
    public getEntakuPlayer(): 1 | 2 | null { return this.state.entakuPlayer; }
    public isEntakuPlayer(player: 1 | 2 | null): boolean {
        return player !== null && this.isEnabled() && this.state.entakuPlayer === player;
    }

    public resetStates(): void {
        this.state = { ...INITIAL_STATE };
    }

    public resetRound(): void {
        this.state.entakuArmed = false;
        this.state.entakuActive = false;
        this.state.entakuOwner = null;
        this.state.entakuPhase = 0;
        this.state.entakuBaseVx = 0;
        this.state.entakuBaseVy = 0;
        this.state.entakuBaseSpeed = 0;
    }

    public onPointScored(): void { this.resetRound(); }

    public armEntaku(owner: 1 | 2): boolean {
        if (!this.isEntakuPlayer(owner)) {
            return false;
        }
        this.state.entakuArmed = true;
        this.state.entakuActive = false;
        this.state.entakuOwner = owner;
        this.state.entakuPhase = 0;
        return true;
    }

    public activateEntaku(vx: number, vy: number): boolean {
        if (!this.state.entakuArmed) {
            return false;
        }
        this.state.entakuArmed = false;
        this.state.entakuActive = true;
        this.state.entakuPhase = 0;
        this.state.entakuBaseVx = vx;
        this.state.entakuBaseVy = vy;
        this.state.entakuBaseSpeed = Math.max(1, Math.hypot(vx, vy));
        return true;
    }

    public endShot(): void {
        this.state.entakuArmed = false;
        this.state.entakuActive = false;
        this.state.entakuOwner = null;
        this.state.entakuPhase = 0;
        this.state.entakuBaseVx = 0;
        this.state.entakuBaseVy = 0;
        this.state.entakuBaseSpeed = 0;
    }

    public isEntakuArmed(): boolean { return this.state.entakuArmed; }
    public isEntakuActive(): boolean { return this.state.entakuActive; }
    public getEntakuOwner(): 1 | 2 | null { return this.state.entakuOwner; }

    public addEntakuPhase(rad: number): number {
        this.state.entakuPhase += rad;
        return this.state.entakuPhase;
    }

    public getEntakuBase(): { vx: number; vy: number; speed: number } {
        return {
            vx: this.state.entakuBaseVx,
            vy: this.state.entakuBaseVy,
            speed: this.state.entakuBaseSpeed,
        };
    }
}
