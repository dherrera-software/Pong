import type { GameMode, PaddleSkin } from '../types';

/**
 * Estado puro de la paleta verde oscuro:
 * - Teni Muhō No Kiwami: misma función que Star Bible (+velocidad paleta/tiro).
 * - Clone Technique: clones al golpear el rival (se gestionan en el controller).
 */
export class DarkGreenAbilitiesManager
{
    private enabled = false;
    private darkGreenPlayer: 1 | 2 | null = null;

    constructor (mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin)
    {
        if (mode === 'local')
        {
            if (skinP1 === 'dark_green') this.setEnabled(true, 1);
            else if (skinP2 === 'dark_green') this.setEnabled(true, 2);
        }
        else if (mode === 'cpu')
        {
            if (skinP1 === 'dark_green') this.setEnabled(true, 1);
        }
    }

    public setEnabled (enabled: boolean, player: 1 | 2 | null = null): void
    {
        this.enabled = enabled;
        this.darkGreenPlayer = enabled ? player : null;
    }

    public isEnabled (): boolean { return this.enabled; }
    public getDarkGreenPlayer (): 1 | 2 | null { return this.darkGreenPlayer; }
    public isDarkGreenPlayer (player: 1 | 2 | null): boolean
    {
        return player !== null && this.enabled && this.darkGreenPlayer === player;
    }

    public resetStates (): void
    {
        this.enabled = false;
        this.darkGreenPlayer = null;
    }

    public resetRound (): void { /* sin estado persistente de ronda */ }
    public onPointScored (): void { this.resetRound(); }
}
