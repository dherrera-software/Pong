import type { GameMode, PaddleSkin } from '../types';

/**
 * Estado puro de la habilidad "Eighth Consciousness" de la paleta gris:
 * - Cada golpe del jugador gris invoca bolas fantasma (máximo 5).
 * - La paleta gris se mueve un 20% más rápido (pasivo, lo aplica InputController).
 *
 * El manager no toca la escena ni la física: solo guarda habilitación y dueño.
 */
export class GrayAbilitiesManager
{
    private enabled = false;
    private grayPlayer: 1 | 2 | null = null;

    constructor (mode: GameMode = 'local', skinP1?: PaddleSkin, skinP2?: PaddleSkin)
    {
        if (mode === 'local')
        {
            if (skinP1 === 'gray') this.setEnabled(true, 1);
            else if (skinP2 === 'gray') this.setEnabled(true, 2);
        }
    }

    public setEnabled (enabled: boolean, player: 1 | 2 | null = null): void
    {
        this.enabled = enabled;
        this.grayPlayer = enabled ? player : null;
    }

    public isEnabled (): boolean { return this.enabled; }
    public getGrayPlayer (): 1 | 2 | null { return this.grayPlayer; }
    public isGrayPlayer (player: 1 | 2 | null): boolean
    {
        return player !== null && this.enabled && this.grayPlayer === player;
    }

    public resetStates (): void
    {
        this.enabled = false;
        this.grayPlayer = null;
    }

    /** Sin estado persistente de ronda: las bolas fantasma viven en el efecto. */
    public resetRound (): void { /* intencionalmente vacío */ }
    public onPointScored (): void { this.resetRound(); }
}
