import type { GameMode, PaddleSkin } from '../types';

export type WhitePaddleAbility =
    | 'none'
    | 'tannhauser_serve'
    | 'tezuka_zone'
    | 'tezuka_phantom'
    | 'world_of_ice';

const RALLY_ABILITIES: readonly WhitePaddleAbility[] = [
    'tezuka_zone',
    'tezuka_phantom',
    'world_of_ice'
];

/**
 * Gestor del modo aleatorio para la paleta blanca en partidas 2 Jugadores (local).
 * Durante el saque, si sirve la paleta blanca, se activa Tannhäuser Serve.
 * Durante el peloteo, cada vez que el rival devuelve la bola (o en la recepción inicial),
 * la paleta blanca activa aleatoriamente Tezuka Zone, Tezuka Phantom o World of Ice,
 * sin repetir consecutivamente la misma habilidad.
 * La habilidad activa es secreta: no se muestra en el HUD ni tiñe la paleta.
 */
export class RandomWhitePaddleManager
{
    private enabled = false;
    private whitePlayer: 1 | 2 | null = null;
    private currentAbility: WhitePaddleAbility = 'none';
    /** Última habilidad activada, para no repetirla de forma consecutiva. */
    private lastAbility: WhitePaddleAbility = 'none';
    /** Bolsa de habilidades restantes del ciclo actual (evita repetir antes de agotar el resto). */
    private remainingAbilities: WhitePaddleAbility[] = [];

    constructor (
        mode: GameMode,
        skinP1: PaddleSkin,
        skinP2: PaddleSkin
    )
    {
        // Solo activo en modo 2 Jugadores (local)
        if (mode === 'local')
        {
            if (skinP1 === 'white')
            {
                this.enabled = true;
                this.whitePlayer = 1;
            }
            else if (skinP2 === 'white')
            {
                this.enabled = true;
                this.whitePlayer = 2;
            }
        }
    }

    public isEnabled (): boolean
    {
        return this.enabled;
    }

    public getWhitePlayer (): 1 | 2 | null
    {
        return this.whitePlayer;
    }

    public isWhitePlayer (player: 1 | 2 | null): boolean
    {
        return player !== null && player === this.whitePlayer;
    }

    public getCurrentAbility (): WhitePaddleAbility
    {
        return this.currentAbility;
    }

    /**
     * Prepara la habilidad de la paleta blanca para un nuevo punto / saque.
     * Si la paleta blanca es la que saca, activa 'tannhauser_serve'.
     * Si el rival saca, la paleta blanca recibe y selecciona una habilidad aleatoria de peloteo.
     */
    public prepareForServe (firstHitter: 1 | 2): WhitePaddleAbility
    {
        if (!this.enabled || !this.whitePlayer)
        {
            this.currentAbility = 'none';
            return 'none';
        }

        if (firstHitter === this.whitePlayer)
        {
            this.currentAbility = 'tannhauser_serve';
            this.lastAbility = 'tannhauser_serve';
            return 'tannhauser_serve';
        }

        // El rival saca: la paleta blanca se prepara con una habilidad aleatoria
        return this.rollRandomRallyAbility();
    }

    /**
     * Invocado cuando el rival golpea la pelota en peloteo.
     * Selecciona una nueva habilidad aleatoria para la paleta blanca.
     */
    public onRivalHit (): WhitePaddleAbility
    {
        if (!this.enabled || !this.whitePlayer)
        {
            return 'none';
        }

        return this.rollRandomRallyAbility();
    }

    /**
     * Selecciona aleatoriamente una habilidad de peloteo (Tezuka Zone, Phantom o World of Ice)
     * usando una bolsa: cada ciclo reparte las tres habilidades una sola vez, sin repetir
     * la última habilidad del ciclo anterior de forma consecutiva.
     */
    private rollRandomRallyAbility (): WhitePaddleAbility
    {
        if (this.remainingAbilities.length === 0)
        {
            this.remainingAbilities = [...RALLY_ABILITIES];

            // Mezcla Fisher-Yates para que el orden del ciclo sea aleatorio.
            for (let i = this.remainingAbilities.length - 1; i > 0; i--)
            {
                const j = Math.floor(Math.random() * (i + 1));
                [this.remainingAbilities[i], this.remainingAbilities[j]] =
                    [this.remainingAbilities[j], this.remainingAbilities[i]];
            }

            // El primer elemento del nuevo ciclo no puede ser el último del anterior.
            if (this.remainingAbilities[0] === this.lastAbility && this.remainingAbilities.length > 1)
            {
                const swapIndex = 1 + Math.floor(Math.random() * (this.remainingAbilities.length - 1));
                [this.remainingAbilities[0], this.remainingAbilities[swapIndex]] =
                    [this.remainingAbilities[swapIndex], this.remainingAbilities[0]];
            }
        }

        const selected = this.remainingAbilities.shift()!;

        this.currentAbility = selected;
        this.lastAbility = selected;
        return selected;
    }

    public resetRound (): void
    {
        this.currentAbility = 'none';
    }
}
