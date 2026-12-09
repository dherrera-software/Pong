import Phaser from 'phaser';
import { BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH } from '../../config/gameplay';

type Sign = 1 | -1;

/**
 * Trayectoria de las habilidades de la paleta rosa.
 *
 * - Temporal Difference Hell: cada rebote contra la pared superior/inferior
 *   lanza la bola en un arco progresivo hacia el rival (igual que la curva de
 *   Tightrope Walking, pero en cualquier pared).
 * - Tightrope Walking: al tocar una zona roja, la bola "camina" pegada a la
 *   red (línea central) durante un instante y después sale en arco hacia el
 *   rival.
 *
 * La curva se calcula rotando el ángulo respecto a la horizontal poco a poco,
 * de modo que la bola nunca invierte su sentido horizontal ni se queda
 * rebotando en vertical sobre sí misma.
 */
export class PinkTrajectory
{
    // Zonas rojas de Tightrope Walking: centro de la pared superior/inferior.
    // 135px de ancho total (antes 90px).
    public static readonly ZONE_HALF_WIDTH = 67.5;
    public static readonly ZONE_CENTER_X = GAME_WIDTH / 2;

    // Curva de Tightrope Walking: pronunciada.
    public static readonly LAUNCH_ANGLE = 1.15; // rad ≈ 66° respecto a la horizontal
    public static readonly END_ANGLE = 0.28;    // rad ≈ 16°: ángulo final del arco
    // Curva de Temporal Difference Hell: un poco menor que la de Tightrope.
    public static readonly HELL_LAUNCH_ANGLE = 0.92; // rad ≈ 53°
    public static readonly HELL_END_ANGLE = 0.22;    // rad ≈ 13°
    public static readonly TEMPORAL_DIFFERENCE_HELL_SPEED_MULTIPLIER = 1.30;
    public static readonly TIGHTROPE_OUTPUT_SPEED_MULTIPLIER = 1.50;
    public static readonly CURVE_RATE = 1.5;         // rad/s de giro progresivo

    // Paseo sobre la red durante Tightrope Walking. La velocidad del paseo es
    // fija (para que se vea como "caminar") y al salir usa +50% de la
    // velocidad que traía la bola.
    public static readonly WALK_DURATION_MS = 900;
    public static readonly WALK_SPEED = 300;

    private curving = false;
    private curveDirection: Sign = 1;
    private curveHorizontalSign: Sign = 1;
    private curveRemaining = 0;
    private curveRate = PinkTrajectory.CURVE_RATE;

    private walking = false;
    private walkRemainingMs = 0;
    private walkDirection: Sign = 1;
    private walkHorizontalSign: Sign = 1;
    private resumeSpeed = 0;

    // Mientras dura el "tiro" de Tightrope (paseo + arco posterior), Temporal
    // Difference Hell no aplica su efecto. Se limpia con el siguiente golpe.
    private tightropeShotActive = false;

    public isWalking (): boolean
    {
        return this.walking;
    }

    public isActive (): boolean
    {
        return this.walking || this.curving;
    }

    /** ¿Sigue en curso el tiro especial de Tightrope Walking? */
    public isTightropeShotActive (): boolean
    {
        return this.tightropeShotActive;
    }

    /** Comprueba si la X de la bola está dentro de la zona roja central. */
    public isInZone (ballX: number): boolean
    {
        return Math.abs(ballX - PinkTrajectory.ZONE_CENTER_X) <= PinkTrajectory.ZONE_HALF_WIDTH;
    }

    /**
     * Temporal Difference Hell: lanza la bola desde la pared en un arco hacia
     * el rival. `direction` es el sentido vertical de salida (1 = abajo,
     * -1 = arriba) y `horizontalSign` el lado hacia el que debe viajar.
     */
    public startHellBounce (
        body: Phaser.Physics.Arcade.Body,
        direction: Sign,
        horizontalSign: Sign
    ): void
    {
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y))
            * PinkTrajectory.TEMPORAL_DIFFERENCE_HELL_SPEED_MULTIPLIER;
        this.launchArc(
            body,
            direction,
            horizontalSign,
            speed,
            PinkTrajectory.HELL_LAUNCH_ANGLE,
            PinkTrajectory.HELL_END_ANGLE,
            PinkTrajectory.CURVE_RATE
        );
    }

    /**
     * Tightrope Walking: pega la bola a la red y la pasea en vertical durante
     * un instante. Al terminar, sale en arco hacia el rival.
     */
    public startWalk (
        ball: Phaser.Physics.Arcade.Image,
        body: Phaser.Physics.Arcade.Body,
        direction: Sign,
        horizontalSign: Sign
    ): void
    {
        this.curving = false;
        this.curveRemaining = 0;

        this.tightropeShotActive = true;
        this.walking = true;
        this.walkDirection = direction;
        this.walkHorizontalSign = horizontalSign;
        this.resumeSpeed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y))
            * PinkTrajectory.TIGHTROPE_OUTPUT_SPEED_MULTIPLIER;
        this.walkRemainingMs = PinkTrajectory.WALK_DURATION_MS;

        ball.setX(PinkTrajectory.ZONE_CENTER_X);
        body.setVelocity(0, direction * PinkTrajectory.WALK_SPEED);
    }

    /**
     * Avanza la caminata o la curva. Devuelve `true` si tomó control de la
     * bola (para que el resto de la física no la sobrescriba).
     */
    public update (deltaMs: number, ball: Phaser.Physics.Arcade.Image): boolean
    {
        const body = ball.body as Phaser.Physics.Arcade.Body;

        if (this.walking)
        {
            this.updateWalk(deltaMs, ball, body);
            return true;
        }

        if (this.curving)
        {
            this.updateCurve(deltaMs, body);
            return true;
        }

        return false;
    }

    /** Detiene la curva progresiva (la bola sigue con su velocidad actual). */
    public endCurve (): void
    {
        this.curving = false;
        this.curveRemaining = 0;
    }

    /** Detiene el paseo sobre la red sin lanzar el arco. */
    public cancelWalk (): void
    {
        this.walking = false;
        this.walkRemainingMs = 0;
    }

    /** Cancela todo (nuevo golpe, saque o bola detenida). */
    public cancel (): void
    {
        this.endCurve();
        this.cancelWalk();
        this.tightropeShotActive = false;
    }

    private updateWalk (
        deltaMs: number,
        ball: Phaser.Physics.Arcade.Image,
        body: Phaser.Physics.Arcade.Body
    ): void
    {
        this.walkRemainingMs -= Math.max(deltaMs, 0);

        const nearTop = ball.y - BALL_RADIUS <= 6;
        const nearBottom = ball.y + BALL_RADIUS >= GAME_HEIGHT - 6;
        const hitOppositeWall =
            (this.walkDirection === -1 && nearTop)
            || (this.walkDirection === 1 && nearBottom);

        if (this.walkRemainingMs <= 0 || hitOppositeWall)
        {
            this.walking = false;

            // Si llegó a la pared opuesta, sale hacia dentro; si no, sigue el
            // mismo sentido vertical con el que caminaba.
            let direction: Sign = this.walkDirection;
            if (hitOppositeWall)
            {
                direction = this.walkDirection === -1 ? 1 : -1;
            }

            this.launchArc(
                body,
                direction,
                this.walkHorizontalSign,
                this.resumeSpeed,
                PinkTrajectory.LAUNCH_ANGLE,
                PinkTrajectory.END_ANGLE,
                PinkTrajectory.CURVE_RATE * PinkTrajectory.TIGHTROPE_OUTPUT_SPEED_MULTIPLIER
            );
            return;
        }

        // Mantener la bola clavada a la red mientras camina.
        ball.setX(PinkTrajectory.ZONE_CENTER_X);
        body.setVelocity(0, this.walkDirection * PinkTrajectory.WALK_SPEED);
    }

    private launchArc (
        body: Phaser.Physics.Arcade.Body,
        direction: Sign,
        horizontalSign: Sign,
        speed: number,
        launchAngleMagnitude: number,
        endAngleMagnitude: number,
        curveRate: number
    ): void
    {
        const launchAngle = direction * launchAngleMagnitude;

        body.setVelocity(
            Math.cos(launchAngle) * speed * horizontalSign,
            Math.sin(launchAngle) * speed
        );

        this.curving = true;
        this.curveHorizontalSign = horizontalSign;
        this.curveRate = curveRate;
        // Girar hacia la horizontal: si sale hacia abajo (1) el ángulo baja;
        // si sale hacia arriba (-1) el ángulo sube.
        this.curveDirection = direction === 1 ? -1 : 1;
        this.curveRemaining = launchAngleMagnitude - endAngleMagnitude;
    }

    private updateCurve (deltaMs: number, body: Phaser.Physics.Arcade.Body): void
    {
        const speed = Math.hypot(body.velocity.x, body.velocity.y);

        if (speed === 0)
        {
            this.endCurve();
            return;
        }

        const dt = Math.min(Math.max(deltaMs, 0), 50) / 1000;
        const step = Math.min(this.curveRate * dt, this.curveRemaining);

        if (step <= 0)
        {
            this.endCurve();
            return;
        }

        this.curveRemaining -= step;

        const deltaAngle = step * this.curveDirection;
        const relativeAngle = Math.atan2(body.velocity.y, Math.abs(body.velocity.x));
        const nextAngle = relativeAngle + deltaAngle;

        body.setVelocity(
            Math.cos(nextAngle) * speed * this.curveHorizontalSign,
            Math.sin(nextAngle) * speed
        );

        if (this.curveRemaining <= 0.0001)
        {
            this.endCurve();
        }
    }
}
