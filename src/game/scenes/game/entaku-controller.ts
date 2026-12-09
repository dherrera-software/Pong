import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    BALL_MAX_SPEED,
    BALL_RADIUS,
    GAME_HEIGHT,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';

/**
 * Controlador de "Entaku Shot" y Star Bible (paleta dorada).
 *
 * - Star Bible: +30% pasivo a la velocidad de la paleta (aplicado en InputController)
 *   y +30% de velocidad a los tiros normales de la paleta dorada.
 * - Entaku Shot: se arma en golpes de peloteo (no en saque);
 *   al rebotar contra la pared superior o inferior pasando el umbral
 *   anticipado de mitad, describe bucles estilo Habu con estela dorada/naranja.
 */
export class EntakuController
{
    private readonly trail: Phaser.GameObjects.Graphics;
    private trailPoints: Array<{ x: number; y: number }> = [];
    private maxVelocityRaised = false;

    constructor(private readonly scene: GameScene) {
        this.trail = scene.add.graphics();
        this.trail.setDepth(4.6);
    }

    /**
     * Evalúa el golpe de paleta para Star Bible (+30% tiro normal) y arma
     * Entaku Shot si corresponde. Devuelve la velocidad final del golpe.
     */
    public onPaddleHit(
        player: 1 | 2,
        isServeHit: boolean,
        currentSpeed: number,
        maxSpeed: number
    ): number {
        const s = this.scene;
        const isGoldHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'gold'
            && s.entakuAbilities.isEntakuPlayer(player);

        s.entakuAbilities.endShot();
        this.stopVisual();

        if (!isGoldHitter) {
            return currentSpeed;
        }

        if (!isServeHit) {
            s.entakuAbilities.armEntaku(player);
        }

        return Math.min(maxSpeed, currentSpeed * (1 + ABILITIES.GOLD.SHOT_SPEED_BOOST_STAR_BIBLE));
    }

    /**
     * Al rebotar en pared: si Entaku estaba armado, lo activa con la dirección
     * post-rebote; si ya estaba activo, lo cancela limpiamente.
     */
    public onWallBounce(body: Phaser.Physics.Arcade.Body, top: boolean): void {
        const s = this.scene;
        if (s.serveInFlight) {
            s.entakuAbilities.endShot();
            this.stopVisual();
            return;
        }

        if (s.entakuAbilities.isEntakuArmed()) {
            const owner = s.entakuAbilities.getEntakuOwner();
            const pastMidfield = owner === 1
                ? s.ball.x >= ABILITIES.GOLD.ENTAKU_ACTIVATION_X_P1
                : owner === 2
                    ? s.ball.x <= ABILITIES.GOLD.ENTAKU_ACTIVATION_X_P2
                    : false;
            if (!pastMidfield) {
                return;
            }
            if (s.entakuAbilities.activateEntaku(body.velocity.x, body.velocity.y)) {
                this.raiseMaxVelocity(body);
                s.ball.y = top ? BALL_RADIUS + 2 : GAME_HEIGHT - BALL_RADIUS - 2;
                body.updateFromGameObject();
            }
            return;
        }

        if (s.entakuAbilities.isEntakuActive()) {
            this.cancelActiveOnWall(body, top);
        }
    }

    /** Actualiza los bucles estilo Habu y la estela dorada/naranja cada frame. */
    public update(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown) {
            this.stopVisual();
            return;
        }

        if (s.serveInFlight) {
            if (s.entakuAbilities.isEntakuActive() || s.entakuAbilities.isEntakuArmed()) {
                s.entakuAbilities.endShot();
            }
            this.stopVisual();
            return;
        }

        if (!s.entakuAbilities.isEntakuActive()) {
            this.stopVisual();
            return;
        }

        const base = s.entakuAbilities.getEntakuBase();
        if (base.speed <= 0) {
            this.stopVisual();
            return;
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;

        const hitTop = s.ball.y <= BALL_RADIUS && body.velocity.y < 0;
        const hitBottom = s.ball.y >= GAME_HEIGHT - BALL_RADIUS && body.velocity.y > 0;
        if (hitTop || hitBottom) {
            s.ball.y = hitTop ? BALL_RADIUS : GAME_HEIGHT - BALL_RADIUS;
            this.cancelActiveOnWall(body, hitTop);
            return;
        }

        const cfg = ABILITIES.GOLD;
        const forwardSpeed = Math.min(
            base.speed * (1 + cfg.ENTAKU_SPEED_BOOST),
            cfg.ENTAKU_MAX_FORWARD_SPEED
        );
        const radius = cfg.ENTAKU_LOOP_RADIUS;
        const strength = cfg.ENTAKU_LOOP_STRENGTH;
        const omega = (strength * forwardSpeed) / radius;
        const phase = s.entakuAbilities.addEntakuPhase((omega * delta) / 1000);

        const dirX = base.vx / base.speed;
        const dirY = base.vy / base.speed;
        const sideSign = dirX >= 0 ? 1 : -1;
        const verticalSign = dirY === 0 ? sideSign : (dirY > 0 ? 1 : -1);
        const loopSign = sideSign * verticalSign;
        const nx = -dirY * loopSign;
        const ny = dirX * loopSign;

        const along = forwardSpeed * (1 + strength * Math.cos(phase));
        const perp = strength * forwardSpeed * Math.sin(phase);
        body.setVelocity(dirX * along + nx * perp, dirY * along + ny * perp);

        this.pushTrailPoint(s.ball.x, s.ball.y);
        this.drawTrail();
    }

    private cancelActiveOnWall(body: Phaser.Physics.Arcade.Body, top: boolean): void {
        const s = this.scene;
        const base = s.entakuAbilities.getEntakuBase();
        s.entakuAbilities.endShot();
        this.stopVisual();
        if (base.speed <= 0) return;

        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const speed = Math.min(s.currentBallSpeed, maxSpeed);
        const dx = base.vx / base.speed;
        let dy = base.vy / base.speed;
        if (top ? dy < 0 : dy > 0) {
            dy = -dy;
        }
        body.setVelocity(dx * speed, dy * speed);
        s.currentBallSpeed = speed;
    }

    private raiseMaxVelocity(body: Phaser.Physics.Arcade.Body): void {
        if (this.maxVelocityRaised) return;
        const max = ABILITIES.GOLD.ENTAKU_MAX_VELOCITY;
        body.setMaxVelocity(max, max);
        this.maxVelocityRaised = true;
    }

    private stopVisual(): void {
        if (this.maxVelocityRaised) {
            const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
            const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
            this.maxVelocityRaised = false;
        }
        if (this.trailPoints.length > 0) {
            this.trailPoints.length = 0;
            this.trail.clear();
        }
    }

    private pushTrailPoint(x: number, y: number): void {
        const points = this.trailPoints;
        const last = points[points.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 1.5) return;

        points.push({ x, y });
        const max = ABILITIES.GOLD.ENTAKU_TRAIL_POINTS;
        if (points.length > max) {
            points.splice(0, points.length - max);
        }
    }

    private drawTrail(): void {
        const g = this.trail;
        g.clear();

        const points = this.trailPoints;
        const total = points.length;
        if (total < 2) return;

        const color = ABILITIES.GOLD.ENTAKU_TRAIL_COLOR;
        const core = ABILITIES.GOLD.ENTAKU_TRAIL_CORE_COLOR;

        for (let i = 1; i < total; i++) {
            const t = i / (total - 1);
            g.lineStyle(3 + t * 9, color, 0.08 + t * 0.34);
            g.beginPath();
            g.moveTo(points[i - 1].x, points[i - 1].y);
            g.lineTo(points[i].x, points[i].y);
            g.strokePath();
        }

        for (let i = 1; i < total; i++) {
            const t = i / (total - 1);
            g.lineStyle(2.5, core, 0.2 + t * 0.8);
            g.beginPath();
            g.moveTo(points[i - 1].x, points[i - 1].y);
            g.lineTo(points[i].x, points[i].y);
            g.strokePath();
        }

        const head = points[total - 1];
        g.fillStyle(color, 0.22);
        g.fillCircle(head.x, head.y, 20);
        g.fillStyle(core, 0.45);
        g.fillCircle(head.x, head.y, 10);
    }

    public destroy(): void {
        this.trail.destroy();
        this.trailPoints.length = 0;
    }

    public clearEffects(): void {
        this.stopVisual();
    }

    public resetRound(): void {
        this.stopVisual();
    }
}
