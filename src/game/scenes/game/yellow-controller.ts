import { ABILITIES } from '../../config/abilities';
import type { GameScene } from './scene-api';

/**
 * Orquesta las dos habilidades de la paleta amarilla:
 * - Spin Serve: ángulo oblicuo + curvatura real de la bola.
 * - Synchro: clon físico presente desde el inicio de la partida.
 */
export class YellowController
{
    constructor (private readonly scene: GameScene)
    {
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
            return;
        }

        this.ensureClone();
    }

    /** Ángulo del saque oblicuo. Devuelve null si la habilidad no está activa. */
    public getServeAngle (_relativeImpact: number): number | null
    {
        if (!this.scene.yellowAbilities.isEnabled())
        {
            return null;
        }

        const {
            SPIN_SERVE_MIN_ANGLE,
            SPIN_SERVE_MAX_ANGLE
        } = ABILITIES.YELLOW;

        const magnitude = SPIN_SERVE_MIN_ANGLE
            + Math.random() * (SPIN_SERVE_MAX_ANGLE - SPIN_SERVE_MIN_ANGLE);

        // Sale hacia arriba y la curva del Spin Serve la empuja hacia abajo.
        return -magnitude;
    }

    public beginSpinServe (angle: number): void
    {
        // La curvatura va en sentido contrario al ángulo inicial para que la
        // bola describa una curva visible sin llegar nunca a la vertical.
        const curveDirection: 1 | -1 = angle > 0 ? -1 : 1;

        this.scene.yellowAbilities.beginSpin(curveDirection);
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
        this.updateSpin(delta);
        this.updateClone(delta);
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

        // Animación visual del spin siempre activa durante la partida;
        // la curva física solo se aplica durante el Spin Serve.
        this.scene.spinServe.update(
            this.scene.ball.x,
            this.scene.ball.y,
            delta,
            manager.isEnabled()
        );
    }

    private applySpinCurve (deltaAngle: number): void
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
        const maxAngle = ABILITIES.YELLOW.SPIN_MAX_ABS_ANGLE;
        const nextAngle = Math.max(
            -maxAngle,
            Math.min(maxAngle, relativeAngle + deltaAngle)
        );

        body.setVelocity(
            Math.cos(nextAngle) * speed * horizontalSign,
            Math.sin(nextAngle) * speed
        );
    }

    private updateClone (_delta: number): void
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

        this.scene.synchroClone.follow(paddle);
    }

    public resetRound (): void
    {
        this.scene.yellowAbilities.resetRound();
        this.scene.spinServe.end();
        this.ensureClone();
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
    }
}
