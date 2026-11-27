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
 * la paleta blanca activa aleatoriamente Tezuka Zone, Tezuka Phantom o World of Ice.
 */
export class RandomWhitePaddleManager
{
    private enabled = false;
    private whitePlayer: 1 | 2 | null = null;
    private currentAbility: WhitePaddleAbility = 'none';
    private lastRallyAbility: WhitePaddleAbility = 'none';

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
     * Selecciona aleatoriamente una habilidad de peloteo (Tezuka Zone, Phantom o World of Ice),
     * procurando no repetir de forma consecutiva la misma habilidad para mayor dinamismo.
     */
    private rollRandomRallyAbility (): WhitePaddleAbility
    {
        const candidates = RALLY_ABILITIES.filter((ab) => ab !== this.lastRallyAbility);
        const pool = candidates.length > 0 ? candidates : RALLY_ABILITIES;
        const index = Math.floor(Math.random() * pool.length);
        const selected = pool[index];

        this.currentAbility = selected;
        this.lastRallyAbility = selected;
        return selected;
    }

    public resetRound (): void
    {
        this.currentAbility = 'none';
    }

    public getAbilityLabel (ability: WhitePaddleAbility): string
    {
        switch (ability)
        {
            case 'tannhauser_serve':
                return 'TANNHAUSER SERVE';
            case 'tezuka_zone':
                return 'TEZUKA ZONE';
            case 'tezuka_phantom':
                return 'TEZUKA PHANTOM';
            case 'world_of_ice':
                return 'WORLD OF ICE';
            default:
                return 'PURE RETRO';
        }
    }

    public getAbilityColor (ability: WhitePaddleAbility): string
    {
        switch (ability)
        {
            case 'tannhauser_serve':
            case 'world_of_ice':
                return '#00ffff';
            case 'tezuka_zone':
                return '#00ff88';
            case 'tezuka_phantom':
                return '#00e5ff';
            default:
                return '#888888';
        }
    }

    public getAuraSkin (ability: WhitePaddleAbility): PaddleSkin
    {
        switch (ability)
        {
            case 'tannhauser_serve':
            case 'world_of_ice':
                return 'cyan';
            case 'tezuka_zone':
            case 'tezuka_phantom':
                return 'green';
            default:
                return 'white';
        }
    }
}
