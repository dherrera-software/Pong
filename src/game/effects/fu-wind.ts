import { BlendModes } from '../utils/phaser-lite';
import { ABILITIES } from '../config/abilities';
import { BALL_RADIUS } from '../config/gameplay';

interface WindStreak {
    x: number;
    y: number;
    vx: number;
    vy: number;
    length: number;
    width: number;
    lifeMs: number;
    maxLifeMs: number;
    wave: number;
}

/**
 * Efecto visual de Fu (paleta negra): "corte de viento" en el primer golpe
 * del saque. Onda de choque, cuchilla perpendicular a la trayectoria y
 * estelas que se quedan atrás mientras la bola sale disparada.
 */
export class FuWindEffect {
    private readonly graphics: Phaser.GameObjects.Graphics;

    private active = false;
    private elapsedMs = 0;
    private hitX = 0;
    private hitY = 0;
    private ballX = 0;
    private ballY = 0;
    private dirX = 1;
    private dirY = 0;
    private spawnAccumulator = 0;
    private readonly streaks: WindStreak[] = [];

    constructor (scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(5.5);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    /** Dispara el corte en el punto del golpe y toma la direccion de la bola. */
    public playSlash (x: number, y: number, vx: number, vy: number): void {
        this.active = true;
        this.elapsedMs = 0;
        this.hitX = x;
        this.hitY = y;
        this.ballX = x;
        this.ballY = y;

        const speed = Math.hypot(vx, vy);
        this.dirX = speed > 0 ? vx / speed : 1;
        this.dirY = speed > 0 ? vy / speed : 0;
        this.spawnAccumulator = 0;
        this.streaks.length = 0;

        for (let i = 0; i < 12; i++) this.spawnStreak(i * 0.045);
    }

    public update (delta: number, ballX: number, ballY: number): void {
        if (!this.active) return;

        this.elapsedMs += delta;
        if (this.elapsedMs >= ABILITIES.BLACK.FU_WIND_DURATION_MS) {
            this.clear();
            return;
        }

        this.ballX = ballX;
        this.ballY = ballY;

        this.spawnAccumulator += delta;
        while (this.spawnAccumulator >= 20) {
            this.spawnAccumulator -= 20;
            this.spawnStreak(Math.random() * 0.35);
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
            streak.wave += delta * 0.02;
        }

        this.draw();
    }

    private spawnStreak (lateral: number): void {
        const spread = (Math.random() - 0.5) * 46;
        const perpX = -this.dirY;
        const perpY = this.dirX;
        const lifeMs = 240 + Math.random() * 260;

        this.streaks.push({
            x: this.ballX + perpX * spread - this.dirX * (6 + Math.random() * 14),
            y: this.ballY + perpY * spread - this.dirY * (6 + Math.random() * 14),
            vx: -this.dirX * (70 + Math.random() * 110) + perpX * lateral * 30,
            vy: -this.dirY * (70 + Math.random() * 110) + perpY * lateral * 30,
            length: 16 + Math.random() * 34,
            width: 1 + Math.random() * 2.2,
            lifeMs,
            maxLifeMs: lifeMs,
            wave: Math.random() * Math.PI * 2
        });
    }

    private draw (): void {
        const g = this.graphics;
        g.clear();

        const progress = this.elapsedMs / ABILITIES.BLACK.FU_WIND_DURATION_MS;
        const fade = 1 - progress;
        const { FU_WIND_OUTER, FU_WIND_MID, FU_WIND_CORE } = ABILITIES.BLACK;
        const perpX = -this.dirY;
        const perpY = this.dirX;

        // Onda de choque expandiendose desde el punto del golpe.
        const ringRadius = 12 + progress * 84;
        g.lineStyle(2.5, FU_WIND_OUTER, fade * 0.55);
        g.strokeCircle(this.hitX, this.hitY, ringRadius);
        g.lineStyle(1, FU_WIND_CORE, fade * 0.35);
        g.strokeCircle(this.hitX, this.hitY, ringRadius * 0.62);

        // Cuchilla perpendicular a la trayectoria: el "corte" del viento.
        const half = 10 + (1 - fade * fade) * 52;
        const ax = this.hitX - perpX * half;
        const ay = this.hitY - perpY * half;
        const bx = this.hitX + perpX * half;
        const by = this.hitY + perpY * half;
        g.lineStyle(12, FU_WIND_OUTER, fade * 0.16);
        g.lineBetween(ax, ay, bx, by);
        g.lineStyle(4, FU_WIND_MID, fade * 0.5);
        g.lineBetween(ax, ay, bx, by);
        g.lineStyle(1.5, FU_WIND_CORE, fade * 0.95);
        g.lineBetween(ax, ay, bx, by);

        // Estelas que se quedan atras, con leve ondulacion lateral.
        for (const streak of this.streaks) {
            const alpha = (streak.lifeMs / streak.maxLifeMs) * 0.72;
            const wobble = Math.sin(streak.wave) * 2.4;
            const x = streak.x + perpX * wobble;
            const y = streak.y + perpY * wobble;
            g.lineStyle(streak.width, FU_WIND_MID, alpha * 0.55);
            g.lineBetween(x, y, x - this.dirX * streak.length, y - this.dirY * streak.length);
            g.lineStyle(1, FU_WIND_CORE, alpha * 0.9);
            g.lineBetween(
                x,
                y,
                x - this.dirX * streak.length * 0.55,
                y - this.dirY * streak.length * 0.55
            );
        }

        // Halo de velocidad alrededor de la bola.
        const haloRadius = BALL_RADIUS + 5 + progress * 9;
        g.lineStyle(2, FU_WIND_CORE, fade * 0.42);
        g.strokeCircle(this.ballX, this.ballY, haloRadius);
        g.fillStyle(FU_WIND_MID, fade * 0.18);
        g.fillCircle(this.ballX, this.ballY, haloRadius * 0.72);
    }

    public clear (): void {
        this.active = false;
        this.streaks.length = 0;
        this.spawnAccumulator = 0;
        this.graphics.clear();
    }

    public destroy (): void {
        this.clear();
        this.graphics.destroy();
    }
}
