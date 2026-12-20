import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    BALL_MAX_SPEED,
    BALL_RADIUS,
    GAME_HEIGHT,
    GAME_WIDTH,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import { HabuVisuals } from '../../effects/habu-visuals';

/**
 * Controlador del Habu (paleta morada).
 *
 * Al cruzar la mitad del campo, describe un látigo serpenteante amplio con
 * giros en horquilla y lazos cerrados, cinta amarilla luminosa fluida,
 * destellos estelares explosivos en cada quiebre y bola estirada en óvalo dorado.
 */
export class PurpleController {
    private readonly visuals: HabuVisuals;
    private maxVelocityRaised = false;
    private initialSign: 1 | -1 = 1;
    private lastSweepIndex = -1;

    constructor(private readonly scene: GameScene) {
        this.visuals = new HabuVisuals(scene);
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
            this.visuals.clear();
            this.visuals.pushTrailPoint(s.ball.x, s.ball.y);
            this.visuals.spawnFlash(s.ball.x, s.ball.y, 44);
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
            this.visuals.spawnFlash(s.ball.x, s.ball.y, 38);
        }

        const sign = (sweepIndex % 2 === 0 ? 1 : -1) * this.initialSign;
        const forwardDir = base.vx >= 0 ? 1 : -1;

        // Barrido amplio con ligero retroceso en el giro para formar horquillas
        // y lazos fluidos estilo Ohabu sin frenar el avance hacia el rival.
        const along = forwardSpeed * (0.16 + 1.05 * Math.sin(u * Math.PI) - 0.24 * Math.sin(u * Math.PI * 2));
        const perp = sign * cfg.HABU_SWEEP_SPEED * (1.20 - 0.34 * u);
        body.setVelocity(forwardDir * along, perp);

        this.visuals.pushTrailPoint(s.ball.x, s.ball.y);
        this.visuals.update(delta, body.velocity.x, body.velocity.y);
    }

    private pickInitialSign(ballY: number, baseVy: number): 1 | -1 {
        if (ballY < 190) return 1;
        if (ballY > GAME_HEIGHT - 190) return -1;
        if (baseVy !== 0) return baseVy > 0 ? 1 : -1;
        return ballY < GAME_HEIGHT / 2 ? 1 : -1;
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
        this.visuals.clear();
    }
}
