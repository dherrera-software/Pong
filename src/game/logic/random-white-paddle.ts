import { ABILITIES } from '../config/abilities';
import type { GameMode, PaddleSkin } from '../types';

export type WhitePaddleAbility =
    | 'none'
    | 'tezuka_zone'
    | 'world_of_ice';

const SERVE_ABILITIES: readonly WhitePaddleAbility[] = [
    'tezuka_zone',
    'world_of_ice'
];

const RALLY_ABILITIES: readonly WhitePaddleAbility[] = [
    'tezuka_zone',
    'world_of_ice'
];

/**
 * Gestor del modo aleatorio para la paleta blanca.
 * En 2 Jugadores local se activa si alguna paleta es blanca.
 * En 1 Jugador puede activarse con la tecla R (toggle para P1).
 *
 * Habilidades activas (de momento): Tezuka Zone y World of Ice.
 * Se reparten en bolsa aleatoria, sin repetir consecutivamente la misma.
 * La habilidad activa es secreta: no se muestra en el HUD ni tiñe la paleta.
 *
 * Además dispone del Rai (mismo que la paleta negra): doble toque arriba/abajo
 * teletransporta en espejo vertical y arma el Rai Shot (+300%). Limitado a
 * ABILITIES.WHITE.RAI_MAX_USES usos por partido; al usarlo se anula la
 * habilidad aleatoria activa hasta el siguiente rollo.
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

    /** Rai: usos restantes por partido. */
    private raiUsesRemaining = ABILITIES.WHITE.RAI_MAX_USES;
    /** Rai: dirección del último toque detectado. */
    private raiLastTapDir: -1 | 1 | null = null;
    /** Rai: timestamp del último toque detectado. */
    private raiLastTapTime = 0;
    /** Rai: el próximo golpe de la blanca sale potenciado tras teletransportarse. */
    private raiShotArmed = false;
    /** Rai Shot activo: la bola viaja con efecto de rayo tras el golpe. */
    private raiShotActive = false;
    /** Dueño del Rai Shot activo. */
    private raiShotOwner: 1 | 2 | null = null;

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

    /** Alterna el modo aleatorio de la paleta blanca (atajo R en 1P). */
    public setEnabled (enabled: boolean, player: 1 | 2 = 1): void
    {
        this.enabled = enabled;
        this.whitePlayer = enabled ? player : null;
        this.currentAbility = 'none';
        this.lastAbility = 'none';
        this.remainingAbilities = [];
        this.resetRaiState();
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
     * Si la paleta blanca es la que saca, activa Tannhäuser Serve o Spin Serve.
     * Si el rival saca, la paleta blanca recibe una habilidad aleatoria de peloteo.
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
            return this.rollRandomServeAbility();
        }

        // El rival saca: la paleta blanca se prepara con una habilidad aleatoria
        return this.rollRandomRallyAbility();
    }

    private rollRandomServeAbility (): WhitePaddleAbility
    {
        const pool = SERVE_ABILITIES.filter((a) => a !== this.lastAbility);
        const choices = pool.length > 0 ? pool : [...SERVE_ABILITIES];
        const selected = choices[Math.floor(Math.random() * choices.length)];

        this.currentAbility = selected;
        this.lastAbility = selected;
        return selected;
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
        this.raiLastTapDir = null;
        this.raiLastTapTime = 0;
        this.raiShotArmed = false;
        this.raiShotActive = false;
        this.raiShotOwner = null;
    }

    // ── Rai ─────────────────────────────────────────────────────────

    /** Reinicia por completo el estado Rai (usos incluidos). */
    private resetRaiState (): void
    {
        this.raiUsesRemaining = ABILITIES.WHITE.RAI_MAX_USES;
        this.raiLastTapDir = null;
        this.raiLastTapTime = 0;
        this.raiShotArmed = false;
        this.raiShotActive = false;
        this.raiShotOwner = null;
    }

    public getRaiUsesRemaining (): number
    {
        return this.raiUsesRemaining;
    }

    public canUseRai (): boolean
    {
        return this.enabled && this.raiUsesRemaining > 0;
    }

    /** Consume un uso de Rai. Devuelve true si se pudo consumir. */
    public consumeRaiUse (): boolean
    {
        if (!this.canUseRai()) return false;
        this.raiUsesRemaining -= 1;
        return true;
    }

    /**
     * Registra un toque de flecha para Rai.
     * Retorna true si se detectó doble toque (ventana de tiempo).
     */
    public registerRaiTap (dir: -1 | 1, nowMs: number): boolean
    {
        const windowMs = ABILITIES.WHITE.RAI_DOUBLE_TAP_WINDOW_MS;

        if (this.raiLastTapDir === dir && nowMs - this.raiLastTapTime <= windowMs)
        {
            this.raiLastTapDir = null;
            this.raiLastTapTime = 0;
            return true;
        }

        this.raiLastTapDir = dir;
        this.raiLastTapTime = nowMs;
        return false;
    }

    public cancelRaiTap (): void
    {
        this.raiLastTapDir = null;
        this.raiLastTapTime = 0;
    }

    /** Arma el tiro potenciado de Rai tras teletransportarse. */
    public armRaiShot (): void
    {
        // Sin límite de tiempo: se cancela solo si el rival toca la bola antes.
        this.raiShotArmed = true;
    }

    /** Consume el tiro potenciado de Rai si está activo. */
    public consumeRaiShot (): boolean
    {
        if (this.enabled && this.raiShotArmed)
        {
            this.raiShotArmed = false;
            return true;
        }
        return false;
    }

    public isRaiShotArmed (): boolean
    {
        return this.enabled && this.raiShotArmed;
    }

    /** Cancela el tiro potenciado de Rai (por ejemplo si el rival toca la bola antes). */
    public cancelRaiShot (): void
    {
        this.raiShotArmed = false;
    }

    public beginRaiShot (owner: 1 | 2): void
    {
        this.raiShotActive = true;
        this.raiShotOwner = owner;
    }

    public endRaiShot (): void
    {
        this.raiShotActive = false;
        this.raiShotOwner = null;
    }

    public isRaiShotActive (): boolean
    {
        return this.enabled && this.raiShotActive;
    }

    public getRaiShotOwner (): 1 | 2 | null
    {
        return this.raiShotOwner;
    }

    /**
     * Anula la habilidad aleatoria activa hasta el siguiente rollo.
     * Solo marca el estado: la limpieza de efectos (Tezuka/hielo) la hace
     * AbilityController.suppressWhiteAbilityForRai.
     */
    public suppressCurrentAbility (): void
    {
        this.currentAbility = 'none';
    }
}
