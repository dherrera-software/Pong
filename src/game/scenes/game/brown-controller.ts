import type { GameScene } from './scene-api';
import { BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH } from '../../config/gameplay';
import { ABILITIES } from '../../config/abilities';

/**
 * Controlador de habilidades de la paleta marrón:
 * - Disappearing Serve: oculta la bola 0.5s durante el saque.
 * - Tsubame Gaeshi: al rebotar en pared pasada la mitad, sigue horizontal (+20% velocidad).
 * - Hakugei: curva forzada a pared, cruce al lado opuesto y salida en ángulo contrario.
 */
export class BrownController {
    private disappearTimer: Phaser.Time.TimerEvent | null = null;
    /** La bola se oculto por Disappearing Serve y hay que restaurarla. */
    private serveHidden = false;

    constructor(private readonly scene: GameScene) {}

    /**
     * Disappearing Serve: se arma en el golpe de saque del jugador marrón
     * (primer golpe de la pelota). La bola se oculta cuando cruza la línea
     * central, durante 0.5s, junto con su estela y efectos.
     */
    public armDisappearingServe(owner: 1 | 2): void {
        const s = this.scene;
        if (!s.brownAbilities.isBrownPlayer(owner)) return;
        s.brownAbilities.armDisappearingServe(owner);
    }

    private updateDisappearingServe(): void {
        const s = this.scene;
        if (!s.brownAbilities.isDisappearingServeArmed()) return;
        if (s.brownAbilities.isDisappearingServeActive()) return;

        const owner = s.brownAbilities.getDisappearingServeArmedOwner();
        if (!owner) return;

        // Solo se activa cuando la pelota del saque ya cruzó el centro hacia
        // el lado rival (el saque lo hizo el jugador marrón).
        const forwardSign: 1 | -1 = owner === 1 ? 1 : -1;
        const crossedCenter = (s.ball.x - (GAME_WIDTH / 2)) * forwardSign >= 0;
        if (!crossedCenter) return;

        s.brownAbilities.disarmDisappearingServe();
        if (!s.brownAbilities.beginDisappearingServe(owner)) return;
        this.hideBallForDisappearingServe();
    }

    /** Oculta la bola y todos sus efectos visuales durante el saque invisible. */
    private hideBallForDisappearingServe(): void {
        const s = this.scene;
        this.clearDisappearTimer();
        this.serveHidden = true;
        s.ball.setVisible(false);
        // Cortar estela propia y el halo/estela amarilla del Spin Serve base.
        s.ballTrail.update(s.ball.x, s.ball.y, false);
        s.spinServe.end();
        this.disappearTimer = s.time.delayedCall(500, () => {
            this.endDisappearingServeVisual();
        });
    }

    /** True mientras la bola está oculta por el Disappearing Serve. */
    public isHidingBall(): boolean {
        return this.serveHidden && this.scene.brownAbilities.isDisappearingServeActive();
    }

    public endDisappearingServeVisual(): void {
        const s = this.scene;
        const wasActive = s.brownAbilities.isDisappearingServeActive();
        const wasHidden = this.serveHidden;
        this.clearDisappearTimer();
        if (wasActive) {
            s.brownAbilities.endDisappearingServe();
        }
        s.brownAbilities.disarmDisappearingServe();
        this.serveHidden = false;
        if (wasHidden || wasActive) {
            s.ball.setVisible(true);
            s.ballTrail.reset(s.ball.x, s.ball.y);
            // El Spin Serve base se reanuda solo en el siguiente update.
        }
    }

    public update(delta: number): void {
        const s = this.scene;

        // Seguridad: si el saque termino y la bola siguio oculta, restaurar.
        if (!s.brownAbilities.isDisappearingServeActive() && this.serveHidden) {
            this.clearDisappearTimer();
            this.serveHidden = false;
            s.ball.setVisible(true);
        }

        this.updateDisappearingServe();

        // Hakugei
        this.updateHakugei(delta);
    }

    /** Tsubame Gaeshi: en pared, continúa horizontal (sin rebote vertical); +20% velocidad. */
    public applyTsubameWallSlide(body: Phaser.Physics.Arcade.Body): boolean {
        const s = this.scene;
        if (!s.brownAbilities.isTsubameActive()) return false;

        // Solo se activa si la pared se golpea habiendo cruzado el centro.
        const owner = s.brownAbilities.getTsubameOwner();
        const forwardSign: 1 | -1 = owner === 1 ? 1 : -1;
        const crossedCenter = (s.ball.x - (GAME_WIDTH / 2)) * forwardSign >= 0;
        if (!crossedCenter) {
            // Puede haber rebotado antes del centro. No cancelar: Tsubame sigue
            // pendiente para una pared posterior que sí esté pasada la mitad.
            return false;
        }

        // Anula rebote vertical; mantiene el sentido horizontal (o empuja hacia
        // el rival si es 0) y aplica el buff de velocidad de Tsubame Gaeshi.
        let vx = body.velocity.x;
        if (Math.abs(vx) < 1) {
            vx = Math.max(200, Math.abs(s.currentBallSpeed)) * forwardSign;
        }
        const speedMultiplier = 1 + ABILITIES.BROWN.TSUBAME_SPEED_BOOST;
        body.setVelocityX(vx * speedMultiplier);
        body.setVelocityY(0);
        s.brownAbilities.endTsubame();
        return true;
    }

    /**
     * Predice la X del impacto contra la pared superior/inferior antes de salir
     * por los lados. Devuelve null si la bola no llegará a ninguna pared.
     */
    public predictWallImpactX(ballX: number, ballY: number, vx: number, vy: number): number | null {
        if (Math.abs(vy) < 0.01) return null;
        const goingUp = vy < 0;
        const yTarget = goingUp ? BALL_RADIUS : (GAME_HEIGHT - BALL_RADIUS);
        const dy = yTarget - ballY;
        const t = dy / vy;
        if (t <= 0) return null;
        const xAtWall = ballX + vx * t;
        // Considera que pega pared si el punto de impacto está dentro del campo (con margen).
        if (xAtWall <= BALL_RADIUS || xAtWall >= GAME_WIDTH - BALL_RADIUS) return null;
        return xAtWall;
    }

    /** True si la bola pegará en pared (en cualquier punto del campo). */
    public willHitWall(ballX: number, ballY: number, vx: number, vy: number): boolean {
        return this.predictWallImpactX(ballX, ballY, vx, vy) !== null;
    }

    /**
     * True si algún impacto contra la pared superior/inferior ocurre pasada
     * la mitad del campo. Revisa rebotes previos antes de salir por los lados.
     */
    public willHitWallAfterCenter(
        ballX: number,
        ballY: number,
        vx: number,
        vy: number,
        forwardSign: 1 | -1
    ): boolean {
        const epsilon = 0.01;
        if (Math.abs(vy) < epsilon) return false;

        const topWall = BALL_RADIUS;
        const bottomWall = GAME_HEIGHT - BALL_RADIUS;
        const leftWall = BALL_RADIUS;
        const rightWall = GAME_WIDTH - BALL_RADIUS;
        const centerX = GAME_WIDTH / 2;
        let x = ballX;
        let y = ballY;
        let verticalVelocity = vy;
        const horizontalVelocity = vx;

        // Límite de seguridad; normalmente se sale antes por una pared lateral.
        for (let bounce = 0; bounce < 32; bounce++) {
            const goingUp = verticalVelocity < 0;
            const yTarget = goingUp ? topWall : bottomWall;
            const dy = yTarget - y;
            const timeToWall = dy / verticalVelocity;
            if (timeToWall <= 0) return false;

            let timeToSide = Infinity;
            if (horizontalVelocity > epsilon) {
                timeToSide = (rightWall - x) / horizontalVelocity;
            } else if (horizontalVelocity < -epsilon) {
                timeToSide = (leftWall - x) / horizontalVelocity;
            }

            if (timeToSide >= 0 && timeToSide <= timeToWall) return false;

            const xAtWall = x + (horizontalVelocity * timeToWall);
            if (xAtWall <= leftWall || xAtWall >= rightWall) return false;

            const pastCenter = forwardSign === 1 ? xAtWall > centerX : xAtWall < centerX;
            if (pastCenter) return true;

            // Rebote previo en pared: revertir solo la vertical y seguir
            // buscando otra pared posterior que esté pasada la mitad.
            x = xAtWall;
            y = yTarget;
            verticalVelocity = -verticalVelocity;
        }

        return false;
    }

    /**
     * Inicia Hakugei en 3 fases:
     * 1) La bola sigue su trayectoria normal hasta cruzar la línea del centro.
     * 2) Curva justo después del centro hasta ponerse vertical y viaja al lado contrario.
     * 3) Al tocar la pared, sigue hacia el rival con un angulo de salida.
     */
    public startHakugei(owner: 1 | 2, body: Phaser.Physics.Arcade.Body): boolean {
        const s = this.scene;
        if (s.brownAbilities.hasAnyActiveEffect()) return false;

        // Pared objetivo = lado vertical contrario al que tendra la bola en la
        // mitad de la pista. Convencion: 1 = superior, -1 = inferior.
        const vy = body.velocity.y;
        const vx = body.velocity.x;
        let targetWall: 1 | -1;
        if (Math.abs(vx) > 1) {
            const tMid = ((GAME_WIDTH / 2) - s.ball.x) / vx;
            const midY = s.ball.y + (vy * tMid);
            targetWall = midY < (GAME_HEIGHT / 2)
                ? -1 // estaba arriba: cruza al lado inferior
                : 1; // estaba abajo: cruza al lado superior
        } else {
            targetWall = s.ball.y < (GAME_HEIGHT / 2) ? -1 : 1;
        }

        // Se conserva para la API; la salida final siempre va hacia dentro.
        const returnVySign: 1 | -1 = targetWall === 1 ? 1 : -1;

        if (!s.brownAbilities.beginHakugei(owner, targetWall, returnVySign)) return false;

        // La fase 1 no altera la velocidad: la bola avanza normal hasta cruzar el centro.
        return true;
    }

    public onHakugeiWallBounce(body: Phaser.Physics.Arcade.Body, _wallDir: 1 | -1): boolean {
        const s = this.scene;
        if (!s.brownAbilities.isHakugeiActive()) return false;
        const phase = s.brownAbilities.getHakugeiPhase();

        if (phase === 'curve_to_wall') {
            // La bola golpeó una pared antes de cruzar el centro: se recalcula
            // el lado objetivo con la nueva trayectoria y el rebote normal sigue.
            const vx = body.velocity.x;
            const vy = body.velocity.y;
            let targetWall: 1 | -1;
            if (Math.abs(vx) > 1) {
                const tMid = ((GAME_WIDTH / 2) - s.ball.x) / vx;
                const midY = s.ball.y + (vy * tMid);
                targetWall = midY < (GAME_HEIGHT / 2) ? -1 : 1;
            } else {
                targetWall = s.ball.y < (GAME_HEIGHT / 2) ? -1 : 1;
            }
            s.brownAbilities.setHakugeiTargetWall(targetWall);
            return false;
        }

        if (phase !== 'to_opposite_wall') return false;

        // Fin de la fase vertical: continuar hacia el rival con angulo.
        const owner = s.brownAbilities.getHakugeiOwner();
        const forwardSign: 1 | -1 = owner === 1 ? 1 : -1;
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const outSpeed = Math.max(speed, s.currentBallSpeed);
        const newVy = _wallDir * Math.abs(outSpeed * 0.5);
        const newVxMag = Math.sqrt(Math.max(1, (outSpeed * outSpeed) - (newVy * newVy)));
        body.setVelocity(forwardSign * newVxMag, newVy);
        s.brownAbilities.endHakugei();
        return true;
    }

    private updateHakugei(deltaMs: number): void {
        const s = this.scene;
        if (!s.brownAbilities.isHakugeiActive()) return;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const phase = s.brownAbilities.getHakugeiPhase();
        if (phase !== 'curve_to_wall') return;

        const owner = s.brownAbilities.getHakugeiOwner();
        const forwardSign: 1 | -1 = owner === 1 ? 1 : -1;

        // Fase 1: la bola avanza recta hasta cruzar la línea del centro.
        const crossedCenter = (s.ball.x - (GAME_WIDTH / 2)) * forwardSign >= 0;
        if (!crossedCenter) return;

        const targetWall = s.brownAbilities.getHakugeiTargetWall();
        if (targetWall === 0) return;

        // Fase 2: girar la velocidad hacia la vertical manteniendo la rapidez.
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const currentAngle = Math.atan2(body.velocity.y, body.velocity.x);
        const targetAngle = targetWall === 1 ? -Math.PI / 2 : Math.PI / 2;

        let diff = targetAngle - currentAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        const turnRate = Math.PI * 2; // rad/s: curva visible pero sin llegar a la paleta rival
        const maxTurn = turnRate * (deltaMs / 1000);

        if (Math.abs(diff) <= maxTurn) {
            // Ya es vertical: viajar recto hasta la pared contraria.
            body.setVelocity(0, targetWall === 1 ? -speed : speed);
            s.brownAbilities.setHakugeiPhase('to_opposite_wall');
            return;
        }

        const nextAngle = currentAngle + (Math.sign(diff) * maxTurn);
        body.setVelocity(Math.cos(nextAngle) * speed, Math.sin(nextAngle) * speed);
    }


    public destroy(): void {
        this.clearDisappearTimer();
        this.serveHidden = false;
    }

    private clearDisappearTimer(): void {
        if (this.disappearTimer) {
            this.disappearTimer.remove(false);
            this.disappearTimer = null;
        }
    }
}

