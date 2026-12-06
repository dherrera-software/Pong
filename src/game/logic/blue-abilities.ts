import type { GameMode, PaddleSkin } from '../types';

/**
 * Estado puro de la paleta azul:
 * - Semigod: igual que Star Bible (+velocidad paleta/tiro).
 * - Yips: efectos por tiempo (invertir controles, parpadeo, silencio).
 */
export class BlueAbilitiesManager
{
    private enabled = false;
    private bluePlayer: 1 | 2 | null = null;

    constructor (mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin)
    {
        if (mode === 'local')
        {
            if (skinP1 === 'blue') this.setEnabled(true, 1);
            else if (skinP2 === 'blue') this.setEnabled(true, 2);
        }
        else if (mode === 'cpu')
        {
            if (skinP1 === 'blue') this.setEnabled(true, 1);
        }
    }

    public setEnabled (enabled: boolean, player: 1 | 2 | null = null): void
    {
        this.enabled = enabled;
        this.bluePlayer = enabled ? player : null;
    }

    public isEnabled (): boolean { return this.enabled; }
    public getBluePlayer (): 1 | 2 | null { return this.bluePlayer; }
    public isBluePlayer (player: 1 | 2 | null): boolean
    {
        return player !== null && this.enabled && this.bluePlayer === player;
    }

    public resetStates (): void
    {
        this.enabled = false;
        this.bluePlayer = null;
    }

    public resetRound (): void { /* sin estado de ronda */ }
    public onPointScored (): void { this.resetRound(); }
}
