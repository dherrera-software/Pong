import { BlendModes } from 'phaser';
import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';

interface HadoukyuStreak {
    x: number;
    y: number;
    vx: number;
    vy: number;
    length: number;
    width: number;
    lifeMs: number;
    maxLifeMs: number;
}

/**
 * Aura de Hadoukyū (paleta naranja): tiñe la bola de celeste y la envuelve
 * en pulsos y estelas mientras el tiro esta activo. Se apaga al devolverla.
 */
export class HadoukyuAuraEffect {
    private readonly graphics: Phaser.GameObjects.Graphics;

    private active = false;
    private elapsedMs = 0;
    private ballX = 0;
    private ballY = 0;
    private dirX = 1;
    private dirY = 0;
    private spawnAccumulator = 0;
    private readonly streaks: HadoukyuStreak[] = [];

    constructor (scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(5.8);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    /** Enciende el celeste en el golpe de Hadoukyū. */
    public begin (ball: Phaser.Physics.Arcade.Image, vx: number, vy: number): void {
        this.active = true;
        this.elapsedMs = 0;
        this.ballX = ball.x;
        this.ballY = ball.y;
        this.setDirection(vx, vy);
        this.spawnAccumulator = 0;
        this.streaks.length = 0;
        ball.setTint(ABILITIES.ORANGE.HADOUKYU_TINT);

        for (let i = 0; i < 14; i++) this.spawnStreak();
    }

    public update (
        delta: number,
        ball: Phaser.Physics.Arcade.Image,
        vx: number,
        vy: number
    ): void {
        if (!this.active) return;

        this.elapsedMs += delta;
        this.ballX = ball.x;
        this.ballY = ball.y;
        this.setDirection(vx, vy);

        this.spawnAccumulator += delta;
        while (this.spawnAccumulator >= 14) {
            this.spawnAccumulator -= 14;
            this.spawnStreak();
        }

        const dt = delta / 1000;
        for (let i = this.streaks.length - 1; i >= 0; i--) {
            const streak = this.streaks[i];
            streak.lifeMs -= delta;
            if (streak.lifeMs <= 0) {
                this.streaks.splice(i, 1);
                continue;
            }
            streak.x += streak.vx * dt;
            streak.y += streak.vy * dt;
        }

        this.draw();
    }

    private setDirection (vx: number, vy: number): void {
        const speed = Math.hypot(vx, vy);
        if (speed <= 0) return;
        this.dirX = vx / speed;
        this.dirY = vy / speed;
    }

    private spawnStreak (): void {
        const spread = (Math.random() - 0.5) * 52;
        const perpX = -this.dirY;
        const perpY = this.dirX;
        const lifeMs = 180 + Math.random() * 220;

        this.streaks.push({
            x: this.ballX + perpX * spread - this.dirX * (6 + Math.random() * 10),
            y: this.ballY + perpY * spread - this.dirY * (6 + Math.random() * 10),
            vx: -this.dirX * (90 + Math.random() * 140),
            vy: -this.dirY * (90 + Math.random() * 140),
            length: 14 + Math.random() * 40,
            width: 1 + Math.random() * 2.4,
            lifeMs,
            maxLifeMs: lifeMs
        });
    }

    private draw (): void {
        const g = this.graphics;
        g.clear();

        const { HADOUKYU_GLOW, HADOUKYU_CORE } = ABILITIES.ORANGE;
        const phase = this.elapsedMs * 0.012;
        const perpX = -this.dirY;
        const perpY = this.dirX;

        // Pulsos concéntricos: la bola late con energía desbordada.
        for (let i = 0; i < 3; i++) {
            const pulse = (Math.sin(phase + i * 2.1) + 1) / 2;
            const radius = BALL_RADIUS + 8 + i * 9 + pulse * 6;
            g.lineStyle(2 - i * 0.4, i === 0 ? HADOUKYU_GLOW : HADOUKYU_CORE, 0.16 + pulse * 0.22);
            g.strokeCircle(this.ballX, this.ballY, radius);
        }

        // Destellos radiales que giran alrededor de la bola.
        for (let i = 0; i < 8; i++) {
            const angle = phase * 0.6 + (i * Math.PI) / 4;
            const inner = BALL_RADIUS + 12;
            const outer = inner + 7 + Math.sin(phase * 1.7 + i) * 4;
            g.lineStyle(1.5, HADOUKYU_CORE, 0.42);
            g.lineBetween(
                this.ballX + Math.cos(angle) * inner,
                this.ballY + Math.sin(angle) * inner,
                this.ballX + Math.cos(angle) * outer,
                this.ballY + Math.sin(angle) * outer
            );
        }

        // Núcleo sobreexpuesto.
        g.fillStyle(HADOUKYU_CORE, 0.3);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS * 0.82);

        // Estelas atras de la bola, alineadas con su trayectoria.
        for (const streak of this.streaks) {
            const alpha = (streak.lifeMs / streak.maxLifeMs) * 0.8;
            g.lineStyle(streak.width, HADOUKYU_GLOW, alpha * 0.55);
            g.lineBetween(
                streak.x,
                streak.y,
                streak.x - this.dirX * streak.length,
                streak.y - this.dirY * streak.length
            );
            g.lineStyle(1, HADOUKYU_CORE, alpha * 0.9);
            g.lineBetween(
                streak.x,
                streak.y,
                streak.x - this.dirX * streak.length * 0.55,
                streak.y - this.dirY * streak.length * 0.55
            );
        }

        // Anillo perpendicular que refuerza la sensación de velocidad.
        const ring = BALL_RADIUS + 26 + Math.sin(phase) * 4;
        g.lineStyle(2, HADOUKYU_GLOW, 0.34);
        g.lineBetween(
            this.ballX - perpX * ring,
            this.ballY - perpY * ring,
            this.ballX + perpX * ring,
            this.ballY + perpY * ring
        );
    }

    /** Al devolver la pelota (o servir / terminar el punto) se pierde el celeste. */
    public end (ball?: Phaser.Physics.Arcade.Image): void {
        if (ball) ball.clearTint();
        this.active = false;
        this.streaks.length = 0;
        this.spawnAccumulator = 0;
        this.graphics.clear();
    }

    public destroy (ball?: Phaser.Physics.Arcade.Image): void {
        this.end(ball);
        this.graphics.destroy();
    }
}
