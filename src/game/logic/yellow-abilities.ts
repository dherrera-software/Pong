import { ABILITIES } from '../config/abilities';
import type { GameMode, PaddleSkin } from '../types';

/**
 * Estado de las habilidades de la paleta amarilla:
 * - Moon Volley: golpe en arco alto con estela amarilla.
 * - Spin Serve: curvatura real de la bola tras el primer rebote en pared.
 * - Synchro: clon defensivo que aparece por temporizador y desaparece
 *   tras un tiempo después de tocar la pelota.
 *
 * El manager no toca la escena ni la física: solo guarda estado.
 * El controlador y BallPhysics aplican los efectos.
 */
export class YellowAbilitiesManager
{
    private enabled = false;
    private yellowPlayer: 1 | 2 | null = null;

    private spinActive = false;
    private spinArmed = false;
    private spinCurve = 0;
    private spinCurveDirection: 1 | -1 = 1;
    private spinElapsedMs = 0;

    private moonVolleyActive = false;
    private moonVolleyRotation = 0;
    private moonVolleyTargetRotation = 0;
    private moonVolleyCurveDirection: 1 | -1 = 1;
    private moonVolleyElapsedMs = 0;

    private cloneActive = false;

    constructor (
        mode: GameMode,
        skinP1: PaddleSkin,
        skinP2: PaddleSkin
    )
    {
        if (mode === 'local')
        {
            if (skinP1 === 'yellow')
            {
                this.enabled = true;
                this.yellowPlayer = 1;
            }
            else if (skinP2 === 'yellow')
            {
                this.enabled = true;
                this.yellowPlayer = 2;
            }
        }

        this.cloneActive = this.enabled;
    }

    public isEnabled (): boolean
    {
        return this.enabled;
    }

    public getYellowPlayer (): 1 | 2 | null
    {
        return this.yellowPlayer;
    }

    public isYellowPlayer (player: 1 | 2 | null): boolean
    {
        return player !== null && this.enabled && player === this.yellowPlayer;
    }

    /** Activa/desactiva la habilidad mediante la tecla O (modo 1 Jugador). */
    public setEnabled (enabled: boolean, player: 1 | 2 = 1): void
    {
        this.enabled = enabled;
        this.yellowPlayer = enabled ? player : null;
        this.resetMatch();
        this.cloneActive = enabled;
    }

    // ── Spin Serve ────────────────────────────────────────────────────────

    public isSpinActive (): boolean
    {
        return this.spinActive;
    }

    public isSpinArmed (): boolean
    {
        return this.spinArmed;
    }

    /** Prepara el Spin Serve: la curva se activa al primer rebote en pared. */
    public armSpin (curveDirection: 1 | -1): void
    {
        this.spinArmed = true;
        this.spinActive = false;
        this.spinCurve = 0;
        this.spinCurveDirection = curveDirection;
        this.spinElapsedMs = 0;
    }

    /** Activa la curva pendiente tras el primer contacto con la pared. */
    public activateArmedSpin (): boolean
    {
        if (!this.spinArmed)
        {
            return false;
        }

        this.spinArmed = false;
        this.spinActive = true;
        this.spinCurve = 0;
        this.spinElapsedMs = 0;
        return true;
    }

    /**
     * Avanza la curvatura del saque.
     * Devuelve el delta de ángulo (rad) que BallPhysics debe aplicar al vector
     * de velocidad. Si el efecto expira, se desactiva y devuelve 0.
     */
    public advanceSpin (deltaMs: number): number
    {
        if (!this.spinActive)
        {
            return 0;
        }

        const {
            SPIN_CURVE_MAX,
            SPIN_CURVE_RATE,
            SPIN_MAX_DURATION_MS
        } = ABILITIES.YELLOW;

        this.spinElapsedMs += deltaMs;

        if (this.spinElapsedMs >= SPIN_MAX_DURATION_MS)
        {
            this.endSpin();
            return 0;
        }

        const remaining = SPIN_CURVE_MAX - Math.abs(this.spinCurve);
        if (remaining <= 0)
        {
            return 0;
        }

        const dt = Math.min(Math.max(deltaMs, 0), 50) / 1000;
        const step = Math.min(SPIN_CURVE_RATE * dt, remaining);
        const deltaAngle = step * this.spinCurveDirection;

        this.spinCurve += deltaAngle;
        return deltaAngle;
    }

    public endSpin (): void
    {
        this.spinActive = false;
        this.spinArmed = false;
        this.spinCurve = 0;
        this.spinElapsedMs = 0;
    }

    // ── Moon Volley ───────────────────────────────────────────────────────

    public isMoonVolleyActive (): boolean
    {
        return this.moonVolleyActive;
    }

    /**
     * Inicia el arco alto. La curva va en sentido contrario al lanzamiento
     * para que la bola suba/baje y luego vuelva hacia el centro del campo.
     */
    public beginMoonVolley (launchAngle: number): void
    {
        const magnitude = Math.abs(launchAngle);

        this.moonVolleyActive = true;
        this.moonVolleyRotation = 0;
        this.moonVolleyTargetRotation = magnitude * 2;
        this.moonVolleyCurveDirection = launchAngle < 0 ? 1 : -1;
        this.moonVolleyElapsedMs = 0;
    }

    /**
     * Avanza el arco girando el vector de velocidad hacia abajo.
     * Devuelve el delta de ángulo (rad) que BallPhysics debe aplicar.
     */
    public advanceMoonVolley (deltaMs: number): number
    {
        if (!this.moonVolleyActive)
        {
            return 0;
        }

        const {
            MOON_VOLLEY_CURVE_RATE,
            MOON_VOLLEY_MAX_DURATION_MS
        } = ABILITIES.YELLOW;

        this.moonVolleyElapsedMs += deltaMs;

        if (this.moonVolleyElapsedMs >= MOON_VOLLEY_MAX_DURATION_MS)
        {
            this.endMoonVolley();
            return 0;
        }

        const remaining = this.moonVolleyTargetRotation - this.moonVolleyRotation;
        if (remaining <= 0)
        {
            this.endMoonVolley();
            return 0;
        }

        const dt = Math.min(Math.max(deltaMs, 0), 50) / 1000;
        const step = Math.min(MOON_VOLLEY_CURVE_RATE * dt, remaining);

        this.moonVolleyRotation += step;

        if (this.moonVolleyRotation >= this.moonVolleyTargetRotation)
        {
            this.endMoonVolley();
        }

        return step * this.moonVolleyCurveDirection;
    }

    public endMoonVolley (): void
    {
        this.moonVolleyActive = false;
        this.moonVolleyRotation = 0;
        this.moonVolleyTargetRotation = 0;
        this.moonVolleyCurveDirection = 1;
        this.moonVolleyElapsedMs = 0;
    }

    // ── Synchro ───────────────────────────────────────────────────────────

    public isCloneActive (): boolean
    {
        return this.cloneActive;
    }

    public spawnClone (): void
    {
        this.cloneActive = true;
    }

    public endClone (): void
    {
        this.cloneActive = false;
    }

    // ── Reset ─────────────────────────────────────────────────────────────

    /** Limpia efectos de ronda; el clon permanece activo durante la partida. */
    public resetRound (): void
    {
        this.endSpin();
        this.endMoonVolley();
    }

    /** Reset completo (al iniciar la partida o al alternar la tecla O). */
    public resetMatch (): void
    {
        this.endSpin();
        this.endMoonVolley();
        this.cloneActive = this.enabled;
    }
}
