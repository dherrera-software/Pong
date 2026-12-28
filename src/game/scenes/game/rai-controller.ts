import { BlendModes } from '../../utils/phaser-lite';
import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    PADDLE_HEIGHT,
    GAME_WIDTH,
    GAME_HEIGHT,
    PADDLE_MARGIN,
    BALL_MAX_SPEED,
    BALL_RADIUS,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import {
    RaiLightningRenderer,
    type LightningBolt,
    type RaiTrailPoint
} from '../../effects/rai-lightning';

const RAI_TRAIL_MAX_AGE_MS = 360;
const RAI_TRAIL_MAX_POINTS = 56;
const RAI_WAVE_OMEGA = Math.PI / 0.095; // medio ciclo ~95ms -> curvas suaves y rápidas

/**
 * Controlador visual del Rai (paletas negra y blanca):
 * - Teletransporte vertical (espejo respecto al centro).
 * - Efecto de rayo/energía azul-blanca con arcos curvos.
 * - Trayectoria eléctrica curva del Rai Shot mientras la bola viaja potenciada.
 */
export class RaiController {
    private readonly lightning: Phaser.GameObjects.Graphics;
    private readonly renderer = new RaiLightningRenderer();
    private bolts: LightningBolt[] = [];
    private trailPoints: RaiTrailPoint[] = [];
    private elapsedMs = 0;
    private raiWaveAngle = 0;
    private raiBaseVx = 0;
    private raiBaseVy = 0;
    private raiSpeed = 0;
    private maxVelocityRaised = false;

    constructor(private readonly scene: GameScene) {
        this.lightning = scene.add.graphics();
        this.lightning.setDepth(4.8);
        this.lightning.setBlendMode(BlendModes.ADD);
    }

    /**
     * Teletransporte Rai: espejo vertical respecto al centro del campo.
     * @param isOwner indica qué jugador(es) controla(n) la paleta a teletransportar.
     * @param player jugador concreto; si se omite se evalúan ambos lados.
     */
    public teleportRai(isOwner: (player: 1 | 2) => boolean, player?: 1 | 2): void {
        const s = this.scene;
        const duration = ABILITIES.BLACK.RAI_LIGHTNING_DURATION_MS;
        const halfH = PADDLE_HEIGHT / 2;

        const targets: Array<{ paddle: Phaser.Physics.Arcade.Image; player: 1 | 2 }> = [];
        if ((player === undefined || player === 1) && isOwner(1)) {
            targets.push({ paddle: s.leftPaddle, player: 1 });
        }
        if ((player === undefined || player === 2) && isOwner(2)) {
            targets.push({ paddle: s.rightPaddle, player: 2 });
        }

        for (const t of targets) {
            const currentY = t.paddle.y;
            const targetY = GAME_HEIGHT - currentY;

            t.paddle.x = Math.min(GAME_WIDTH - PADDLE_MARGIN, Math.max(PADDLE_MARGIN, t.paddle.x));
            t.paddle.setY(Math.min(GAME_HEIGHT - halfH, Math.max(halfH, targetY)));

            const body = t.paddle.body as Phaser.Physics.Arcade.Body;
            body.setVelocityX(0);
            body.setVelocityY(0);

            this.spawnBolt(t.paddle.x, t.paddle.y, duration, t.player === 1 ? 1 : -1);
        }

        s.cameras.main.shake(70, 0.002);
    }

    /** Efecto visual del Rai Shot en el impacto inicial. */
    public playRaiShotEffect(x: number, y: number): void {
        const duration = ABILITIES.BLACK.RAI_LIGHTNING_DURATION_MS;
        this.spawnBolt(x, y, duration, 1);
        this.spawnBolt(x + 6, y - 8, Math.floor(duration * 0.75), -1);
        this.scene.cameras.main.shake(90, 0.003);

        // Capturar dirección base para la trayectoria eléctrica curva.
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
        this.raiBaseVx = body.velocity.x;
        this.raiBaseVy = body.velocity.y;
        this.raiSpeed = Math.max(1, Math.hypot(this.raiBaseVx, this.raiBaseVy));
        // Permitir que el boost de Rai supere el tope normal durante el tiro.
        body.setMaxVelocity(Math.max(this.raiSpeed * 1.2, 2500), Math.max(this.raiSpeed * 1.2, 2500));
        this.maxVelocityRaised = true;
        this.raiWaveAngle = this.raiBaseVy >= 0 ? 0 : Math.PI;
        this.trailPoints.length = 0;
        this.pushTrailPoint(x, y);
    }

    private spawnBolt(x: number, y: number, duration: number, side: -1 | 1): void {
        this.bolts.push({
            x,
            y,
            lifeMs: duration,
            maxLifeMs: duration,
            ageMs: 0,
            side,
            seed: Math.floor(Math.random() * 10000)
        });
    }

    public update(delta: number): void {
        const s = this.scene;
        const raiEnabled = s.blackAbilities.isEnabled() || (s.randomWhiteManager?.isEnabled() ?? false);
        if (s.isGameOver || s.isPaused || s.isCountdown || !raiEnabled) {
            this.restoreMaxVelocity();
            this.clearBolts();
            return;
        }

        this.elapsedMs += delta;

        // Mientras el Rai Shot está activo, mover la bola en ondas curvas y registrar su estela eléctrica.
        const raiShotActive = s.blackAbilities.isRaiShotActive()
            || (s.randomWhiteManager?.isRaiShotActive() ?? false);
        if (raiShotActive && !s.isServing) {
            this.updateRaiTrajectory(delta);
            this.pushTrailPoint(s.ball.x, s.ball.y);
        } else {
            this.restoreMaxVelocity();
        }

        for (let i = this.bolts.length - 1; i >= 0; i--) {
            this.bolts[i].lifeMs -= delta;
            this.bolts[i].ageMs += delta;
            if (this.bolts[i].lifeMs <= 0) this.bolts.splice(i, 1);
        }

        for (let i = this.trailPoints.length - 1; i >= 0; i--) {
            this.trailPoints[i].ageMs += delta;
            if (this.trailPoints[i].ageMs >= this.trailPoints[i].maxAgeMs) {
                this.trailPoints.splice(i, 1);
            }
        }

        if (this.bolts.length > 0 || this.trailPoints.length >= 2) {
            this.renderer.draw(this.lightning, this.bolts, this.trailPoints, this.elapsedMs);
        } else {
            this.lightning.clear();
        }
    }

    /**
     * Trayectoria eléctrica del Rai Shot: onda curva fluida (cada cresta es una curva suave).
     */
    private updateRaiTrajectory(delta: number): void {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        if (this.raiSpeed <= 0) return;

        this.raiWaveAngle += (delta / 1000) * RAI_WAVE_OMEGA;

        const forwardDir: 1 | -1 = this.raiBaseVx >= 0 ? 1 : -1;
        const forwardSpeed = Math.max(1, this.raiSpeed);

        // Onda armónica continua: las crestas y valles son curvas en lugar de puntas.
        const wave = Math.cos(this.raiWaveAngle);
        let vx = forwardDir * Math.max(140, forwardSpeed * 0.55);
        let vy = wave * forwardSpeed * 1.25;

        // Rebote suave en bordes superior/inferior para no salir del campo.
        const nextY = s.ball.y + (vy * delta) / 1000;
        if ((nextY <= BALL_RADIUS && vy < 0) || (nextY >= GAME_HEIGHT - BALL_RADIUS && vy > 0)) {
            vy = -vy;
            this.raiWaveAngle = Math.PI - this.raiWaveAngle;
        }

        const mag = Math.max(1, Math.hypot(vx, vy));
        const scale = forwardSpeed / mag;
        vx *= scale;
        vy *= scale;

        body.setVelocity(vx, vy);
    }

    private pushTrailPoint(x: number, y: number): void {
        const last = this.trailPoints[this.trailPoints.length - 1];
        if (last && Math.hypot(x - last.x, y - last.y) < 3) return;

        this.trailPoints.push({ x, y, ageMs: 0, maxAgeMs: RAI_TRAIL_MAX_AGE_MS });
        if (this.trailPoints.length > RAI_TRAIL_MAX_POINTS) {
            this.trailPoints.splice(0, this.trailPoints.length - RAI_TRAIL_MAX_POINTS);
        }
    }

    private restoreMaxVelocity(): void {
        if (!this.maxVelocityRaised) return;
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body | undefined;
        if (body) {
            const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
        }
        this.maxVelocityRaised = false;
        this.raiSpeed = 0;
    }

    private clearBolts(): void {
        this.bolts.length = 0;
        this.trailPoints.length = 0;
        this.lightning.clear();
    }

    public clearEffects(): void {
        this.clearBolts();
    }

    public destroy(): void {
        this.clearBolts();
        this.lightning.destroy();
    }
}
