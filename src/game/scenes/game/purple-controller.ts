import { BlendModes } from 'phaser';
import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    BALL_MAX_SPEED,
    BALL_RADIUS,
    GAME_HEIGHT,
    GAME_WIDTH,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';

interface CornerFlash {
    x: number;
    y: number;
    lifeMs: number;
    maxLifeMs: number;
    radius: number;
    rotation: number;
}

/**
 * Controlador del Habu (paleta morada).
 *
 * Al cruzar la mitad del campo, describe un látigo serpenteante amplio en
 * zigzag con quiebres/picos marcados, cinta amarilla luminosa y destellos
 * estelares en cada giro brusco (estilo Ohabu del anime).
 */
export class PurpleController {
    private readonly trail: Phaser.GameObjects.Graphics;
    private trailPoints: Array<{ x: number; y: number }> = [];
    private flashes: CornerFlash[] = [];
    private maxVelocityRaised = false;
    private initialSign: 1 | -1 = 1;
    private lastSweepIndex = -1;

    constructor(private readonly scene: GameScene) {
        this.trail = scene.add.graphics();
        this.trail.setDepth(4.6);
        this.trail.setBlendMode(BlendModes.ADD);
    }

    /**
     * Habu: se arma al golpear en peloteo y se activa al cruzar la mitad del campo.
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
            const base = s.purpleAbilities.getHabuBase();
            this.initialSign = this.pickInitialSign(s.ball.y, base.vy);
            this.lastSweepIndex = 0;
            this.trailPoints.length = 0;
            this.pushTrailPoint(s.ball.x, s.ball.y);
            this.spawnFlash(s.ball.x, s.ball.y, 30);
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

        // Red de seguridad: si el látigo toca una pared moviéndose hacia ella,
        // termina y devuelve la trayectoria normal dentro del campo.
        const hitTop = s.ball.y <= BALL_RADIUS && body.velocity.y < 0;
        const hitBottom = s.ball.y >= GAME_HEIGHT - BALL_RADIUS && body.velocity.y > 0;
        if (hitTop || hitBottom) {
            s.ball.y = hitTop ? BALL_RADIUS : GAME_HEIGHT - BALL_RADIUS;
            s.purpleAbilities.endHabu();
            this.stopVisual();

            const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            const speed = Math.min(base.speed, maxSpeed);
            const dx = base.vx / base.speed;
            let dy = base.vy / base.speed;
            if (hitTop ? dy < 0 : dy > 0) {
                dy = -dy;
            }
            body.setVelocity(dx * speed, dy * speed);
            s.currentBallSpeed = speed;
            return;
        }

        const cfg = ABILITIES.PURPLE;
        const forwardSpeed = Math.min(
            base.speed * (1 + cfg.HABU_SPEED_BOOST),
            cfg.HABU_MAX_FORWARD_SPEED
        );
        const phase = s.purpleAbilities.addHabuPhase(delta / cfg.HABU_SWEEP_DURATION_MS);
        const sweepIndex = Math.floor(phase);
        const u = phase - sweepIndex;

        if (sweepIndex > this.lastSweepIndex) {
            this.lastSweepIndex = sweepIndex;
            this.spawnFlash(s.ball.x, s.ball.y, 28);
        }

        const sign = (sweepIndex % 2 === 0 ? 1 : -1) * this.initialSign;
        const forwardDir = base.vx >= 0 ? 1 : -1;

        // Barrido ancho con desaceleración breve en el vértice para formar
        // picos agudos y cinta curvada estilo látigo.
        const along = forwardSpeed * (0.35 + Math.sin(u * Math.PI));
        const perp = sign * cfg.HABU_SWEEP_SPEED * (1.15 - 0.30 * u);
        body.setVelocity(forwardDir * along, perp);

        this.updateFlashes(delta);
        this.pushTrailPoint(s.ball.x, s.ball.y);
        this.drawTrail();
    }

    private pickInitialSign(ballY: number, baseVy: number): 1 | -1 {
        if (ballY < 190) return 1;
        if (ballY > GAME_HEIGHT - 190) return -1;
        if (baseVy !== 0) return baseVy > 0 ? 1 : -1;
        return ballY < GAME_HEIGHT / 2 ? 1 : -1;
    }

    private spawnFlash(x: number, y: number, radius: number): void {
        const maxLifeMs = ABILITIES.PURPLE.HABU_FLASH_DURATION_MS;
        this.flashes.push({
            x,
            y,
            lifeMs: maxLifeMs,
            maxLifeMs,
            radius,
            rotation: Math.random() * Math.PI
        });
    }

    private updateFlashes(delta: number): void {
        for (let i = this.flashes.length - 1; i >= 0; i--) {
            this.flashes[i].lifeMs -= delta;
            if (this.flashes[i].lifeMs <= 0) {
                this.flashes.splice(i, 1);
            }
        }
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
            const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
            this.maxVelocityRaised = false;
        }
        this.lastSweepIndex = -1;
        if (this.trailPoints.length > 0 || this.flashes.length > 0) {
            this.trailPoints.length = 0;
            this.flashes.length = 0;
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
        const color = ABILITIES.PURPLE.HABU_TRAIL_COLOR;
        const core = ABILITIES.PURPLE.HABU_TRAIL_CORE_COLOR;

        if (total >= 2) {
            // Cinta exterior ancha amarilla luminosa (efecto látigo del anime).
            for (let i = 1; i < total; i++) {
                const t = i / (total - 1);
                g.lineStyle(4 + t * 14, color, 0.14 + t * 0.42);
                g.beginPath();
                g.moveTo(points[i - 1].x, points[i - 1].y);
                g.lineTo(points[i].x, points[i].y);
                g.strokePath();
            }

            // Núcleo blanco-dorado intenso.
            for (let i = 1; i < total; i++) {
                const t = i / (total - 1);
                g.lineStyle(2 + t * 4, core, 0.28 + t * 0.72);
                g.beginPath();
                g.moveTo(points[i - 1].x, points[i - 1].y);
                g.lineTo(points[i].x, points[i].y);
                g.strokePath();
            }

            const head = points[total - 1];
            g.fillStyle(color, 0.28);
            g.fillCircle(head.x, head.y, 22);
            g.fillStyle(core, 0.55);
            g.fillCircle(head.x, head.y, 11);
        }

        // Destellos estelares en cada vértice/giro brusco.
        for (const flash of this.flashes) {
            this.drawStarburst(g, flash, color, core);
        }
    }

    private drawStarburst(
        g: Phaser.GameObjects.Graphics,
        flash: CornerFlash,
        color: number,
        core: number
    ): void {
        const progress = Math.max(0, flash.lifeMs / flash.maxLifeMs);
        const outerR = flash.radius * (0.55 + 0.65 * progress);
        const innerR = outerR * 0.34;
        const spikes = 8;

        g.fillStyle(color, 0.55 * progress);
        g.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
            const angle = flash.rotation + (i * Math.PI) / spikes;
            const r = i % 2 === 0 ? outerR : innerR;
            const px = flash.x + Math.cos(angle) * r;
            const py = flash.y + Math.sin(angle) * r;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
        g.closePath();
        g.fillPath();

        g.fillStyle(core, 0.85 * progress);
        g.fillCircle(flash.x, flash.y, outerR * 0.28);
    }
}
