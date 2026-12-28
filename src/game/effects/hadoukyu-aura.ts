import { BlendModes } from '../utils/phaser-lite';
import { BALL_RADIUS } from '../config/gameplay';

interface WakeRing {
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    ageMs: number;
    maxAgeMs: number;
}

interface SpeedStreak {
    backOffset: number;
    sideOffset: number;
    spreadSlope: number;
    length: number;
    width: number;
    lifeMs: number;
    maxLifeMs: number;
    color: number;
}

/**
 * Efecto visual de Hadoukyū (paleta naranja) estilo ruptura del espacio:
 * - Pelota azul-celeste incandescente con halo de plasma blanco.
 * - Cono sónico y anillos de choque que dejan el espacio "quebrado" detrás.
 * - Ráfaga intensa de líneas de velocidad blancas/azules/cian hacia atrás.
 */
export class HadoukyuAuraEffect {
    private readonly graphics: Phaser.GameObjects.Graphics;

    private active = false;
    private elapsedMs = 0;
    private ballX = 0;
    private ballY = 0;
    private dirX = 1;
    private dirY = 0;
    private ringAccumulator = 0;
    private streakAccumulator = 0;
    private readonly rings: WakeRing[] = [];
    private readonly streaks: SpeedStreak[] = [];

    constructor (scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.graphics.setDepth(5.8);
        this.graphics.setBlendMode(BlendModes.ADD);
    }

    /** Enciende el efecto azul de ruptura espacial al golpear con Hadoukyū. */
    public begin (ball: Phaser.Physics.Arcade.Image, vx: number, vy: number): void {
        this.active = true;
        this.elapsedMs = 0;
        this.ballX = ball.x;
        this.ballY = ball.y;
        this.setDirection(vx, vy);
        this.ringAccumulator = 0;
        this.streakAccumulator = 0;
        this.rings.length = 0;
        this.streaks.length = 0;
        ball.setTint(0x80f4ff);

        // Anillo y ráfaga inicial instantánea en el golpe.
        this.spawnRing();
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

        this.ringAccumulator += delta;
        while (this.ringAccumulator >= 52) {
            this.ringAccumulator -= 52;
            this.spawnRing();
        }

        this.streakAccumulator += delta;
        while (this.streakAccumulator >= 10) {
            this.streakAccumulator -= 10;
            this.spawnStreak();
        }

        for (let i = this.rings.length - 1; i >= 0; i--) {
            this.rings[i].ageMs += delta;
            if (this.rings[i].ageMs >= this.rings[i].maxAgeMs) {
                this.rings.splice(i, 1);
            }
        }

        for (let i = this.streaks.length - 1; i >= 0; i--) {
            const st = this.streaks[i];
            st.lifeMs -= delta;
            if (st.lifeMs <= 0) {
                this.streaks.splice(i, 1);
                continue;
            }
            st.backOffset += delta * 0.42;
        }

        this.draw();
    }

    private setDirection (vx: number, vy: number): void {
        const speed = Math.hypot(vx, vy);
        if (speed <= 0) return;
        this.dirX = vx / speed;
        this.dirY = vy / speed;
    }

    private spawnRing (): void {
        this.rings.push({
            x: this.ballX,
            y: this.ballY,
            dirX: this.dirX,
            dirY: this.dirY,
            ageMs: 0,
            maxAgeMs: 260
        });
    }

    private spawnStreak (): void {
        const palette = [0xffffff, 0x7dd3fc, 0x2563eb, 0x00d9ff];
        const maxLifeMs = 150 + Math.random() * 140;
        const sideSign = Math.random() < 0.5 ? -1 : 1;
        this.streaks.push({
            backOffset: Math.random() * 14,
            sideOffset: sideSign * (4 + Math.random() * 20),
            spreadSlope: sideSign * (0.14 + Math.random() * 0.42),
            length: 48 + Math.random() * 95,
            width: 1.4 + Math.random() * 3.0,
            lifeMs: maxLifeMs,
            maxLifeMs,
            color: palette[Math.floor(Math.random() * palette.length)]
        });
    }

    private draw (): void {
        const g = this.graphics;
        g.clear();

        const backX = -this.dirX;
        const backY = -this.dirY;
        const perpX = -this.dirY;
        const perpY = this.dirX;
        const toWorld = (b: number, s: number): { x: number; y: number } => ({
            x: this.ballX + backX * b + perpX * s,
            y: this.ballY + backY * b + perpY * s
        });

        // 1) Anillos de choque elípticos dejados atrás al romper el aire/espacio.
        for (const ring of this.rings) {
            const p = Math.min(1, ring.ageMs / ring.maxAgeMs);
            const fade = Math.max(0, 1 - p);
            const rx = (12 + p * 34);
            const ry = (22 + p * 54);
            const rPerpX = -ring.dirY;
            const rPerpY = ring.dirX;

            const drawEllipseRing = (scale: number, width: number, color: number, alpha: number): void => {
                const steps = 18;
                g.lineStyle(width, color, alpha);
                g.beginPath();
                for (let i = 0; i <= steps; i++) {
                    const a = (Math.PI * 2 * i) / steps;
                    const lx = Math.cos(a) * rx * scale * 0.45;
                    const ly = Math.sin(a) * ry * scale;
                    const px = ring.x + ring.dirX * lx + rPerpX * ly;
                    const py = ring.y + ring.dirY * lx + rPerpY * ly;
                    if (i === 0) g.moveTo(px, py);
                    else g.lineTo(px, py);
                }
                g.strokePath();
            };

            drawEllipseRing(1.06, 6, 0x0055ff, fade * 0.28);
            drawEllipseRing(1.0, 2.5, 0x67e8f9, fade * 0.58);
            drawEllipseRing(0.97, 1.2, 0xffffff, fade * 0.72);
        }

        // 2) Estela / cono Mach azul oscuro -> cian -> blanco rasgando detrás de la bola.
        this.drawMachCone(g, toWorld, 195, 72, 0x0044ff, 0.26);
        this.drawMachCone(g, toWorld, 155, 52, 0x00b7ff, 0.36);
        this.drawMachCone(g, toWorld, 108, 30, 0xd8f8ff, 0.45);

        // 3) Líneas de velocidad intensas saliendo radialmente hacia atrás.
        for (const st of this.streaks) {
            const fade = Math.max(0, st.lifeMs / st.maxLifeMs);
            const s0 = st.sideOffset + st.backOffset * st.spreadSlope;
            const s1 = s0 + st.length * st.spreadSlope;
            const p0 = toWorld(st.backOffset, s0);
            const p1 = toWorld(st.backOffset + st.length, s1);

            g.lineStyle(st.width * 2.1, st.color, fade * 0.32);
            g.beginPath();
            g.moveTo(p0.x, p0.y);
            g.lineTo(p1.x, p1.y);
            g.strokePath();

            g.lineStyle(Math.max(1, st.width * 0.75), 0xffffff, fade * 0.75);
            g.beginPath();
            g.moveTo(p0.x, p0.y);
            g.lineTo(p1.x, p1.y);
            g.strokePath();
        }

        // 4) Grietas espaciales cortas (destellos en ángulo) detrás de la pelota.
        const bucket = Math.floor(this.elapsedMs / 50);
        for (let i = 0; i < 4; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            const dist = 16 + i * 24 + this.noise(7, i, bucket) * 8;
            const baseSide = side * (10 + i * 10);
            const c0 = toWorld(dist, baseSide);
            const c1 = toWorld(dist + 16, baseSide + side * (10 + this.noise(19, i, bucket) * 8));
            const c2 = toWorld(dist + 28, baseSide + side * (4 + this.noise(31, i, bucket) * 9));
            g.lineStyle(2.4, 0x38bdf8, 0.55);
            g.beginPath();
            g.moveTo(c0.x, c0.y);
            g.lineTo(c1.x, c1.y);
            g.lineTo(c2.x, c2.y);
            g.strokePath();
            g.lineStyle(1, 0xffffff, 0.85);
            g.beginPath();
            g.moveTo(c0.x, c0.y);
            g.lineTo(c1.x, c1.y);
            g.lineTo(c2.x, c2.y);
            g.strokePath();
        }

        // 5) Pelota azul-celeste incandescente con núcleo blanco.
        const pulse = Math.sin(this.elapsedMs * 0.03) * 2;
        g.fillStyle(0x0066ff, 0.36);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS * 2.55 + pulse);
        g.fillStyle(0x00d9ff, 0.52);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS * 1.85 + pulse * 0.6);
        g.fillStyle(0xa5f3fc, 0.78);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS * 1.3);
        g.fillStyle(0xffffff, 0.96);
        g.fillCircle(this.ballX, this.ballY, BALL_RADIUS * 0.92);
    }

    private drawMachCone (
        g: Phaser.GameObjects.Graphics,
        toWorld: (b: number, s: number) => { x: number; y: number },
        length: number,
        halfW: number,
        color: number,
        alpha: number
    ): void {
        const nose = toWorld(-BALL_RADIUS * 1.1, 0);
        const top = toWorld(length, halfW);
        const bot = toWorld(length, -halfW);
        const midTop = toWorld(length * 0.38, halfW * 0.58);
        const midBot = toWorld(length * 0.38, -halfW * 0.58);

        g.fillStyle(color, alpha);
        g.beginPath();
        g.moveTo(nose.x, nose.y);
        g.lineTo(midTop.x, midTop.y);
        g.lineTo(top.x, top.y);
        g.lineTo(bot.x, bot.y);
        g.lineTo(midBot.x, midBot.y);
        g.closePath();
        g.fillPath();
    }

    private noise (seed: number, index: number, bucket: number): number {
        const n = Math.sin(seed * 12.9898 + index * 78.233 + bucket * 37.719) * 43758.5453;
        return (n - Math.floor(n)) * 2 - 1;
    }

    /** Indica si el efecto Hadoukyū está activo actualmente. */
    public isActive (): boolean {
        return this.active;
    }

    /** Al devolver la pelota (o servir / terminar el punto) se limpia el efecto. */
    public end (ball?: Phaser.Physics.Arcade.Image): void {
        if (ball) ball.clearTint();
        this.active = false;
        this.rings.length = 0;
        this.streaks.length = 0;
        this.ringAccumulator = 0;
        this.streakAccumulator = 0;
        this.graphics.clear();
    }

    public destroy (ball?: Phaser.Physics.Arcade.Image): void {
        this.end(ball);
        this.graphics.destroy();
    }
}
