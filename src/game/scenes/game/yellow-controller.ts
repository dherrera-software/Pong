import { ABILITIES } from '../../config/abilities';
import { BALL_RADIUS, PADDLE_HEIGHT, PADDLE_WIDTH } from '../../config/gameplay';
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
    private onCloneHit?: (impactY?: number) => void;
    private synchroHitCooldownMs = 0;
    private prevBallX: number | null = null;
    private prevBallY: number | null = null;

    constructor (private readonly scene: GameScene)
    {
        this.moonVolley = new MoonVolleyEffect(scene);
    }

    /**
     * Registra la colisión bola–clon. El clon solo intercepta la bola cuando
     * esta viaja hacia la paleta dueña (o si viene un Habu rival), así nunca bloquea el propio tiro.
     */
    public bindBall (
        ball: Phaser.Physics.Arcade.Image,
        onHit: (impactY?: number) => void
    ): void
    {
        this.onCloneHit = onHit;
        this.scene.physics.add.collider(
            ball,
            this.scene.synchroClone.getImage(),
            () => {
                this.synchroHitCooldownMs = 120;
                onHit();
                this.prevBallX = ball.x;
                this.prevBallY = ball.y;
            },
            () => {
                if (!this.scene.yellowAbilities.isEnabled() || this.synchroHitCooldownMs > 0)
                {
                    return false;
                }

                const owner = this.scene.yellowAbilities.getYellowPlayer();
                if (!owner || !this.scene.synchroClone.isActive() || this.scene.serveInFlight)
                {
                    return false;
                }

                const velocityX = (ball.body as Phaser.Physics.Arcade.Body).velocity.x;
                const incomingByVel = owner === 1 ? velocityX < 0 : velocityX > 0;
                const incomingHabu = this.scene.purpleAbilities.isHabuActive()
                    && this.scene.purpleAbilities.getShotOwner() !== owner;
                return incomingByVel || incomingHabu;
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
        // es el estilo base de la pelota: se muestra siempre, salvo cuando el
        // Disappearing Serve oculta la bola durante 0.5s.
        const ballHidden = this.scene.brown.isHidingBall();
        this.scene.spinServe.update(
            this.scene.ball.x,
            this.scene.ball.y,
            delta,
            !ballHidden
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
        this.synchroHitCooldownMs = Math.max(0, this.synchroHitCooldownMs - delta);
        const manager = this.scene.yellowAbilities;

        if (!manager.isEnabled())
        {
            this.prevBallX = null;
            this.prevBallY = null;
            if (this.scene.synchroClone.isActive())
            {
                this.scene.synchroClone.clear();
            }
            return;
        }

        const owner = manager.getYellowPlayer();
        if (!owner)
        {
            this.prevBallX = null;
            this.prevBallY = null;
            return;
        }

        const paddle = owner === 1 ? this.scene.leftPaddle : this.scene.rightPaddle;

        if (!this.scene.synchroClone.isActive())
        {
            manager.spawnClone();
            this.scene.synchroClone.spawn(owner, paddle);
        }

        this.scene.synchroClone.follow(paddle, delta);

        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown || s.serveInFlight || !s.synchroClone.isActive())
        {
            this.prevBallX = null;
            this.prevBallY = null;
            return;
        }

        const ball = s.ball;
        const body = ball.body as Phaser.Physics.Arcade.Body;
        const x0 = this.prevBallX ?? ball.x;
        const y0 = this.prevBallY ?? ball.y;
        const cloneImg = s.synchroClone.getImage();
        const incomingByVel = owner === 1 ? body.velocity.x < 0 : body.velocity.x > 0;
        const incomingHabu = s.purpleAbilities.isHabuActive()
            && s.purpleAbilities.getShotOwner() !== owner;

        if (this.synchroHitCooldownMs === 0 && (incomingByVel || incomingHabu))
        {
            const hit = this.segmentIntersectsPaddle(x0, y0, ball.x, ball.y, cloneImg.x, cloneImg.y);
            if (hit)
            {
                this.synchroHitCooldownMs = 120;
                this.onCloneHit?.(hit.hitY);
            }
        }

        this.prevBallX = ball.x;
        this.prevBallY = ball.y;
    }

    /** Intersección continua segmento-AABB expandida para evitar tunneling en Synchro. */
    private segmentIntersectsPaddle (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        cx: number,
        cy: number
    ): { t: number; hitY: number } | null
    {
        const halfW = PADDLE_WIDTH / 2 + BALL_RADIUS;
        const halfH = PADDLE_HEIGHT / 2 + BALL_RADIUS;
        const minX = cx - halfW;
        const maxX = cx + halfW;
        const minY = cy - halfH;
        const maxY = cy + halfH;

        const dx = x1 - x0;
        const dy = y1 - y0;
        let tMin = 0;
        let tMax = 1;

        if (Math.abs(dx) < 1e-6) {
            if (x0 < minX || x0 > maxX) return null;
        } else {
            let tx1 = (minX - x0) / dx;
            let tx2 = (maxX - x0) / dx;
            if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
            tMin = Math.max(tMin, tx1);
            tMax = Math.min(tMax, tx2);
            if (tMin > tMax) return null;
        }

        if (Math.abs(dy) < 1e-6) {
            if (y0 < minY || y0 > maxY) return null;
        } else {
            let ty1 = (minY - y0) / dy;
            let ty2 = (maxY - y0) / dy;
            if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
            tMin = Math.max(tMin, ty1);
            tMax = Math.min(tMax, ty2);
            if (tMin > tMax) return null;
        }

        return { t: tMin, hitY: y0 + dy * tMin };
    }

    public resetRound (): void
    {
        this.prevBallX = null;
        this.prevBallY = null;
        this.synchroHitCooldownMs = 0;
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
        this.prevBallX = null;
        this.prevBallY = null;
        this.synchroHitCooldownMs = 0;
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
        this.prevBallX = null;
        this.prevBallY = null;
        this.synchroHitCooldownMs = 0;
        this.scene.spinServe.destroy();
        this.scene.synchroClone.destroy();
        this.moonVolley.destroy();
    }
}
