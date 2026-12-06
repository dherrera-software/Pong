import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { PADDLE_HEIGHT, GAME_WIDTH, GAME_HEIGHT, PADDLE_MARGIN } from '../../config/gameplay';

interface LightningBolt {
    x: number;
    y: number;
    lifeMs: number;
    maxLifeMs: number;
    side: -1 | 1;
}

/**
 * Controlador visual de Rai (paleta negra):
 * - Doble toque flecha izquierda/derecha teletransporta la paleta a dicho lado.
 * - Genera un efecto visual de rayo (rayo irregular con núcleo brillante).
 */
export class BlackController {
    private readonly lightning: Phaser.GameObjects.Graphics;
    private bolts: LightningBolt[] = [];

    constructor(private readonly scene: GameScene) {
        this.lightning = scene.add.graphics();
        this.lightning.setDepth(4.8);
        this.lightning.setBlendMode(1); // ADD (glow)
    }

    /**
     * Ejecuta el teletransporte Rai: mueve la(s) paleta(s) negra(s) al reflejo
     * vertical respecto al centro del campo (espejo Y). Si está en Y=100 (arriba)
     * se va a Y=500 (abajo); si está en Y=400 (abajo) se va a Y=200 (arriba).
     */
    public teleportRai(): void {
        const s = this.scene;
        const duration = ABILITIES.BLACK.RAI_LIGHTNING_DURATION_MS;
        const halfH = PADDLE_HEIGHT / 2;

        const targets: Array<{ paddle: Phaser.Physics.Arcade.Image }> = [];
        if (s.blackAbilities.isBlackPlayer(1)) {
            targets.push({ paddle: s.leftPaddle });
        }
        if (s.blackAbilities.isBlackPlayer(2)) {
            targets.push({ paddle: s.rightPaddle });
        }

        for (const t of targets) {
            const currentY = t.paddle.y;
            const targetY = GAME_HEIGHT - currentY;

            t.paddle.x = Math.min(GAME_WIDTH - PADDLE_MARGIN, Math.max(PADDLE_MARGIN, t.paddle.x));
            t.paddle.setY(Math.min(GAME_HEIGHT - halfH, Math.max(halfH, targetY)));

            const body = t.paddle.body as Phaser.Physics.Arcade.Body;
            body.setVelocityX(0);
            body.setVelocityY(0);

            // Efecto de rayo en la posición de llegada.
            this.bolts.push({
                x: t.paddle.x,
                y: t.paddle.y,
                lifeMs: duration,
                maxLifeMs: duration,
                side: 1
            });
        }

        // Sacudida de cámara al teletransportarse.
        s.cameras.main.shake(70, 0.002);
    }

    public update(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isPaused || s.isCountdown || !s.blackAbilities.isEnabled()) {
            this.clearBolts();
            return;
        }

        // Avanzar vida de los rayos y eliminar expirados.
        for (let i = this.bolts.length - 1; i >= 0; i--) {
            this.bolts[i].lifeMs -= delta;
            if (this.bolts[i].lifeMs <= 0) {
                this.bolts.splice(i, 1);
            }
        }

        if (this.bolts.length > 0) {
            this.drawLightning();
        } else {
            this.lightning.clear();
        }
    }

    private drawLightning(): void {
        const g = this.lightning;
        g.clear();

        const color = ABILITIES.BLACK.RAI_LIGHTNING_COLOR;
        const core = ABILITIES.BLACK.RAI_LIGHTNING_CORE;
        const halfH = PADDLE_HEIGHT / 2 + 10;
        const segments = 9;

        for (const bolt of this.bolts) {
            const progress = Math.max(0, bolt.lifeMs / bolt.maxLifeMs);
            const alpha = Math.sin(progress * Math.PI) * 0.85;

            // Rayo irregular vertical (sube y baja alrededor de la paleta).
            g.lineStyle(4, color, alpha * 0.55);
            g.beginPath();
            g.moveTo(bolt.x, bolt.y - halfH);
            for (let i = 1; i <= segments; i++) {
                const t = i / segments;
                const ty = bolt.y - halfH + t * (halfH * 2);
                // Desplazamiento horizontal oscilante para formar el zigzag del rayo.
                const jitter = Math.sin(t * Math.PI * 4 + bolt.side * 2) * 14 * bolt.side;
                const x = bolt.x + jitter * (1 - progress * 0.4);
                g.lineTo(x, ty);
            }
            g.strokePath();

            // Núcleo brillante del rayo.
            g.fillStyle(core, alpha * 0.95);
            g.fillCircle(bolt.x, bolt.y, 7 + 5 * progress);
            g.fillStyle(color, alpha * 0.5);
            g.fillCircle(bolt.x, bolt.y, 3);
        }
    }

    private clearBolts(): void {
        this.bolts.length = 0;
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
