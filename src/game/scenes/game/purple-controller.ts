import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { BALL_MAX_SPEED, BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH } from '../../config/gameplay';

/**
 * Controlador del Habu (paleta morada).
 *
 * El Habu describe una cicloide alargada (prolata): la bola avanza hacia el
 * rival mientras traza grandes bucles dorados, como en el anime. Para que los
 * bucles sean apreciables se dibuja una estela persistente con degradado.
 */
export class PurpleController {
    private readonly trail: Phaser.GameObjects.Graphics;
    private trailPoints: Array<{ x: number; y: number }> = [];
    private maxVelocityRaised = false;

    constructor(private readonly scene: GameScene) {
        this.trail = scene.add.graphics();
        this.trail.setDepth(4.6);
    }

    /**
     * Habu: se arma al golpear y se activa al cruzar la mitad del campo.
     * Una vez activo, la velocidad sigue una cicloide prolata (bucles).
     */
    public updateHabu(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown) {
            this.stopVisual();
            return;
        }

        // Un saque no puede heredar un Habu de un punto anterior.
        if (s.serveInFlight) {
            if (s.purpleAbilities.isHabuActive() || s.purpleAbilities.isHabuArmed()) {
                s.purpleAbilities.endHabu();
            }
            this.stopVisual();
            return;
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;

        if (s.purpleAbilities.isHabuArmed()) {
            const owner = s.purpleAbilities.getShotOwner();
            const mid = GAME_WIDTH / 2;
            const crossed = owner === 1 ? s.ball.x >= mid : s.ball.x <= mid;
            if (!crossed) {
                this.stopVisual();
                return;
            }
            s.purpleAbilities.activateHabu();
            this.raiseMaxVelocity(body);
        }

        if (!s.purpleAbilities.isHabuActive()) {
            this.stopVisual();
            return;
        }

        const base = s.purpleAbilities.getHabuBase();
        if (base.speed <= 0) {
            this.stopVisual();
            return;
        }

        // Red de seguridad: si el bucle intenta salir por arriba/abajo, el Habu
        // termina y la bola continúa con su trayectoria normal dentro del campo.
        const radiusBall = BALL_RADIUS;
        if (s.ball.y <= radiusBall || s.ball.y >= GAME_HEIGHT - radiusBall) {
            const top = s.ball.y <= radiusBall;
            s.ball.y = top ? radiusBall : GAME_HEIGHT - radiusBall;
            s.purpleAbilities.endHabu();
            this.stopVisual();

            const speed = Math.min(base.speed, BALL_MAX_SPEED);
            const dx = base.vx / base.speed;
            let dy = base.vy / base.speed;
            if (top ? dy < 0 : dy > 0) {
                dy = -dy;
            }
            body.setVelocity(dx * speed, dy * speed);
            s.currentBallSpeed = speed;
            return;
        }

        // Velocidad media hacia el rival (limitada para que el bucle no
        // atraviese la paleta a demasiada velocidad).
        const forwardSpeed = Math.min(
            base.speed * (1 + ABILITIES.PURPLE.HABU_SPEED_BOOST),
            ABILITIES.PURPLE.HABU_MAX_FORWARD_SPEED
        );
        const radius = ABILITIES.PURPLE.HABU_LOOP_RADIUS;
        const strength = ABILITIES.PURPLE.HABU_LOOP_STRENGTH;
        const omega = (strength * forwardSpeed) / radius;
        const phase = s.purpleAbilities.addHabuPhase((omega * delta) / 1000);

        const dirX = base.vx / base.speed;
        const dirY = base.vy / base.speed;
        const nx = -dirY;
        const ny = dirX;

        // Cicloide prolata: componente longitudinal oscilante (llega a ser
        // negativa y genera el lazo) + componente perpendicular sinusoidal.
        const along = forwardSpeed * (1 + strength * Math.cos(phase));
        const perp = strength * forwardSpeed * Math.sin(phase);
        body.setVelocity(dirX * along + nx * perp, dirY * along + ny * perp);

        this.pushTrailPoint(s.ball.x, s.ball.y);
        this.drawTrail();
    }

    private raiseMaxVelocity(body: Phaser.Physics.Arcade.Body): void {
        if (this.maxVelocityRaised) return;
        const max = ABILITIES.PURPLE.HABU_MAX_VELOCITY;
        body.setMaxVelocity(max, max);
        this.maxVelocityRaised = true;
    }

    private stopVisual(): void {
        if (this.maxVelocityRaised) {
            const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
            body.setMaxVelocity(BALL_MAX_SPEED * 1.2, BALL_MAX_SPEED * 1.2);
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
        const max = ABILITIES.PURPLE.HABU_TRAIL_POINTS;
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

        const color = ABILITIES.PURPLE.HABU_TRAIL_COLOR;
        const core = ABILITIES.PURPLE.HABU_TRAIL_CORE_COLOR;

        // Halo dorado ancho (glow) con opacidad creciente hacia la bola.
        for (let i = 1; i < total; i++) {
            const t = i / (total - 1);
            g.lineStyle(3 + t * 9, color, 0.08 + t * 0.34);
            g.beginPath();
            g.moveTo(points[i - 1].x, points[i - 1].y);
            g.lineTo(points[i].x, points[i].y);
            g.strokePath();
        }

        // Núcleo brillante para que los bucles se lean con claridad.
        for (let i = 1; i < total; i++) {
            const t = i / (total - 1);
            g.lineStyle(2.5, core, 0.2 + t * 0.8);
            g.beginPath();
            g.moveTo(points[i - 1].x, points[i - 1].y);
            g.lineTo(points[i].x, points[i].y);
            g.strokePath();
        }

        // Halo alrededor de la bola para reforzar el brillo dorado.
        const head = points[total - 1];
        g.fillStyle(color, 0.22);
        g.fillCircle(head.x, head.y, 20);
        g.fillStyle(core, 0.45);
        g.fillCircle(head.x, head.y, 10);
    }
}
