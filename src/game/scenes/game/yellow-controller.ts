import { ABILITIES } from '../../config/abilities';
import { MoonVolleyEffect } from '../../effects/moon-volley';
import type { GameScene } from './scene-api';

/**
 * Orquesta las habilidades de la paleta amarilla:
 * - Moon Volley: arco alto con estela amarilla en cada golpe real.
 * - Spin Serve: curvatura real de la bola tras el primer rebote en pared.
 * - Synchro: clon físico presente desde el inicio de la partida.
 */
export class YellowController
{
    private readonly moonVolley: MoonVolleyEffect;

    constructor (private readonly scene: GameScene)
    {
        this.moonVolley = new MoonVolleyEffect(scene);
    }

    /**
     * Registra la colisión bola–clon. El clon solo intercepta la bola cuando
     * esta viaja hacia la paleta dueña, así nunca bloquea el propio tiro.
     */
    public bindBall (
        ball: Phaser.Physics.Arcade.Image,
        onHit: () => void
    ): void
    {
        this.scene.physics.add.collider(
            ball,
            this.scene.synchroClone.getImage(),
            onHit,
            () => {
                if (!this.scene.yellowAbilities.isEnabled())
                {
                    return false;
                }

                const owner = this.scene.yellowAbilities.getYellowPlayer();
                if (!owner || !this.scene.synchroClone.isActive() || this.scene.serveInFlight)
                {
                    return false;
                }

                const velocityX = (ball.body as Phaser.Physics.Arcade.Body).velocity.x;
                return owner === 1 ? velocityX < 0 : velocityX > 0;
            }
        );
    }

    public setEnabled (enabled: boolean, player: 1 | 2 = 1): void
    {
        this.scene.yellowAbilities.setEnabled(enabled, player);

        if (!enabled)
        {
            this.scene.spinServe.end();
            this.scene.synchroClone.clear();
            this.moonVolley.clear();
            return;
        }

        this.ensureClone();
    }

    /**
     * Ángulo de salida del arco alto. La dirección vertical sigue el lado
     * al que se devuelve la bola, para que el arco tenga un aporte real.
     */
    public getMoonVolleyAngle (relativeImpact: number): number | null
    {
        if (!this.scene.yellowAbilities.isEnabled())
        {
            return null;
        }

        const {
            MOON_VOLLEY_MIN_ANGLE,
            MOON_VOLLEY_MAX_ANGLE
        } = ABILITIES.YELLOW;

        const magnitude = MOON_VOLLEY_MIN_ANGLE
            + Math.random() * (MOON_VOLLEY_MAX_ANGLE - MOON_VOLLEY_MIN_ANGLE);

        // La curva se traza hacia el lado de la devolución: arriba si el
        // impacto es en la parte superior, abajo si es en la inferior.
        // En impactos centrados se elige un lado aleatorio para mantener
        // el arco impredecible.
        let direction: 1 | -1;
        if (Math.abs(relativeImpact) < 0.12)
        {
            direction = Math.random() < 0.5 ? -1 : 1;
        }
        else
        {
            direction = relativeImpact < 0 ? -1 : 1;
        }

        return magnitude * direction;
    }

    public beginMoonVolley (angle: number): void
    {
        this.scene.yellowAbilities.beginMoonVolley(angle);
        this.moonVolley.begin(this.scene.ball.x, this.scene.ball.y);
    }

    public endMoonVolley (): void
    {
        this.scene.yellowAbilities.endMoonVolley();
    }

    public beginSpinServe (angle: number): void
    {
        // La curvatura va en sentido contrario al ángulo inicial para que la
        // bola describa una curva visible sin llegar nunca a la vertical.
        const curveDirection: 1 | -1 = angle > 0 ? -1 : 1;

        // El Spin Serve se arma en el golpe y se activa al primer contacto con pared.
        this.scene.yellowAbilities.armSpin(curveDirection);
        this.scene.spinServe.begin(this.scene.ball.x, this.scene.ball.y);
    }

    public endSpin (): void
    {
        this.scene.yellowAbilities.endSpin();
        this.scene.spinServe.end();
    }

    /** El clon ya no desaparece por impacto; se mantiene este hook por compatibilidad. */
    public notifyCloneHit (): void
    {
        // Sin efecto: el clon permanece activo durante la partida.
    }

    public updateEffects (delta: number): void
    {
        this.updateMoonVolley(delta);
        this.updateSpin(delta);
        this.updateClone(delta);
    }

    private updateMoonVolley (delta: number): void
    {
        const manager = this.scene.yellowAbilities;

        if (manager.isMoonVolleyActive())
        {
            const deltaAngle = manager.advanceMoonVolley(delta);
            if (deltaAngle !== 0)
            {
                this.applyAngularCurve(deltaAngle, ABILITIES.YELLOW.SPIN_MAX_ABS_ANGLE);
            }
        }

        this.moonVolley.update(
            this.scene.ball.x,
            this.scene.ball.y,
            delta,
            manager.isMoonVolleyActive()
        );
    }

    private updateSpin (delta: number): void
    {
        const manager = this.scene.yellowAbilities;

        if (manager.isSpinActive())
        {
            const deltaAngle = manager.advanceSpin(delta);
            if (deltaAngle !== 0)
            {
                this.applySpinCurve(deltaAngle);
            }
        }

        // El aspecto visual del Spin Serve (halo, estela y puntos giratorios)
        // es el estilo base de la pelota: se muestra siempre, con o sin
        // habilidades activas. La curva física solo se aplica durante el saque.
        this.scene.spinServe.update(
            this.scene.ball.x,
            this.scene.ball.y,
            delta,
            true
        );
    }

    private applySpinCurve (deltaAngle: number): void
    {
        this.applyAngularCurve(deltaAngle, ABILITIES.YELLOW.SPIN_MAX_ABS_ANGLE);
    }

    private applyAngularCurve (deltaAngle: number, maxAngle: number): void
    {
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
        const vx = body.velocity.x;
        const vy = body.velocity.y;

        if (vx === 0 && vy === 0)
        {
            return;
        }

        const speed = Math.hypot(vx, vy);
        const horizontalSign = vx < 0 ? -1 : 1;
        const relativeAngle = Math.atan2(vy, Math.abs(vx));
        const nextAngle = Math.max(
            -maxAngle,
            Math.min(maxAngle, relativeAngle + deltaAngle)
        );

        body.setVelocity(
            Math.cos(nextAngle) * speed * horizontalSign,
            Math.sin(nextAngle) * speed
        );
    }

    private updateClone (delta: number): void
    {
        const manager = this.scene.yellowAbilities;

        if (!manager.isEnabled())
        {
            if (this.scene.synchroClone.isActive())
            {
                this.scene.synchroClone.clear();
            }
            return;
        }

        const owner = manager.getYellowPlayer();
        if (!owner)
        {
            return;
        }

        const paddle = owner === 1 ? this.scene.leftPaddle : this.scene.rightPaddle;

        if (!this.scene.synchroClone.isActive())
        {
            manager.spawnClone();
            this.scene.synchroClone.spawn(owner, paddle);
        }

        this.scene.synchroClone.follow(paddle, delta);
    }

    public resetRound (): void
    {
        this.scene.yellowAbilities.resetRound();
        this.scene.spinServe.end();
        this.moonVolley.clear();
        this.ensureClone();

        const owner = this.scene.yellowAbilities.getYellowPlayer();
        if (owner)
        {
            this.scene.synchroClone.resetToCenter(owner);
        }
    }

    /** Limpia efectos sin regenerar el clon (Game Over, pausa o salida). */
    public clearEffects (): void
    {
        this.scene.yellowAbilities.resetRound();
        this.scene.spinServe.end();
        this.scene.synchroClone.clear();
        this.moonVolley.clear();
    }

    private ensureClone (): void
    {
        const manager = this.scene.yellowAbilities;
        if (!manager.isEnabled())
        {
            return;
        }

        const owner = manager.getYellowPlayer();
        if (!owner || this.scene.synchroClone.isActive())
        {
            return;
        }

        const paddle = owner === 1 ? this.scene.leftPaddle : this.scene.rightPaddle;
        manager.spawnClone();
        this.scene.synchroClone.spawn(owner, paddle);
    }

    public destroy (): void
    {
        this.scene.spinServe.destroy();
        this.scene.synchroClone.destroy();
        this.moonVolley.destroy();
    }
}
