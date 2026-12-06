import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { GAME_WIDTH, GAME_HEIGHT, PADDLE_HEIGHT, PADDLE_WIDTH, PADDLE_MARGIN, BALL_RADIUS, MAX_BOUNCE_ANGLE } from '../../config/gameplay';
import { PaddleKiAura } from '../../effects/paddle-aura';
import { emitSparks } from '../../particles';
import { playSfx } from '../../audio/sound';

interface CloneItem {
    image: Phaser.Physics.Arcade.Image;
    aura: PaddleKiAura;
}

/**
 * Controlador de la paleta verde oscuro:
 * - Teni Muhō No Kiwami: +20% velocidad paleta y +30% velocidad tiro normal
 *   (aplicado en InputController / BallPhysics, como Star Bible).
 * - Clone Technique: cada vez que el rival golpea la bola, aparece un clon
 *   aleatorio en nuestro lado del campo. Desaparece al golpear la bola o cuando
 *   la paleta original devuelve.
 */
export class DarkGreenController
{
    private readonly clones: CloneItem[] = [];
    private spawnAccumulator = 0;

    constructor (private readonly scene: GameScene) {}

    /** Genera un clon en el lado del jugador verde oscuro. */
    public spawnCloneOnOpponentHit (): void
    {
        this.spawnClone();
    }

    private spawnClone (): void
    {
        const s = this.scene;
        if (!s.darkGreenAbilities.isEnabled()) return;

        const owner = s.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;
        if (this.clones.length >= ABILITIES.DARK_GREEN.CLONE_MAX) return;

        const marginY = ABILITIES.DARK_GREEN.CLONE_MARGIN_Y;
        const centerMargin = ABILITIES.DARK_GREEN.CLONE_CENTER_MARGIN;
        const minX = owner === 1 ? PADDLE_MARGIN + 10 : (GAME_WIDTH / 2 + centerMargin);
        const maxX = owner === 1 ? (GAME_WIDTH / 2 - centerMargin) : (GAME_WIDTH - PADDLE_MARGIN - 10);
        const x = minX + Math.random() * Math.max(1, (maxX - minX));

        // Elegir Y dejando aberturas para que la pelota pueda pasar.
        const y = this.pickCloneY(marginY);

        const texture = owner === 1 ? 'neon-paddle-p1' : 'neon-paddle-p2';
        const image = s.physics.add.image(x, y, texture);
        image.setDepth(4);
        image.setAlpha(0.9);

        const body = image.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setImmovable(true);
        body.setSize(PADDLE_WIDTH, PADDLE_HEIGHT, true);

        const aura = new PaddleKiAura(s, 'dark_green');
        aura.update(image, true, false, 16);

        image.setScale(0.6);
        s.tweens.add({ targets: image, scale: 1, duration: 120, ease: 'Quad.Out' });

        this.clones.push({ image, aura });
    }

    private pickCloneY(marginY: number): number
    {
        const minY = marginY;
        const maxY = GAME_HEIGHT - marginY;
        const minGap = PADDLE_HEIGHT + BALL_RADIUS * 2 + 30; // espacio para que pase la bola

        // Intentar varias veces encontrar una posición que no tape huecos existentes.
        for (let attempt = 0; attempt < 12; attempt++) {
            const y = minY + Math.random() * (maxY - minY);
            const tooClose = this.clones.some((c) => Math.abs(c.image.y - y) < minGap);
            if (!tooClose) return y;
        }

        // Fallback: colocar en el hueco más grande.
        const points = [minY, ...this.clones.map((c) => c.image.y), maxY].sort((a, b) => a - b);
        let bestMid = GAME_HEIGHT / 2;
        let bestGap = -1;
        for (let i = 0; i < points.length - 1; i++) {
            const gap = points[i + 1] - points[i];
            if (gap > bestGap) {
                bestGap = gap;
                bestMid = points[i] + gap / 2;
            }
        }
        return Math.max(minY, Math.min(maxY, bestMid));
    }

    /** Si la bola toca un clon, lo devuelve y elimina el clon. */
    public update (_delta: number): void
    {
        const s = this.scene;
        if (!s.darkGreenAbilities.isEnabled()) {
            if (this.clones.length > 0) this.clearClones();
            this.spawnAccumulator = 0;
            return;
        }
        if (s.isGameOver || s.isServing || s.isCountdown) return;

        // Mientras más avance el tiempo, más clones (hasta el máximo), dejando huecos.
        this.spawnAccumulator += _delta;
        const interval = ABILITIES.DARK_GREEN.CLONE_SPAWN_INTERVAL_MS;
        while (this.spawnAccumulator >= interval) {
            this.spawnAccumulator -= interval;
            if (this.clones.length < ABILITIES.DARK_GREEN.CLONE_MAX) {
                this.spawnClone();
            }
        }

        const ball = s.ball;
        const bBody = ball.body as Phaser.Physics.Arcade.Body;

        for (let i = this.clones.length - 1; i >= 0; i--) {
            const clone = this.clones[i];
            clone.aura.update(clone.image, true, false, _delta);

            if (this.overlapsBall(clone.image, ball)) {
                this.deflectBallFromClone(clone, bBody);
                this.destroyClone(clone);
            }
        }
    }

    private overlapsBall(cloneImg: Phaser.Physics.Arcade.Image, ball: Phaser.Physics.Arcade.Image): boolean
    {
        const dx = Math.abs(ball.x - cloneImg.x);
        const dy = Math.abs(ball.y - cloneImg.y);
        return dx <= (PADDLE_WIDTH / 2 + BALL_RADIUS) && dy <= (PADDLE_HEIGHT / 2 + BALL_RADIUS);
    }

    private deflectBallFromClone(clone: CloneItem, _body: Phaser.Physics.Arcade.Body): void
    {
        const s = this.scene as any;
        if (s.ballPhysics && typeof s.ballPhysics.handleDarkGreenCloneHit === 'function') {
            s.ballPhysics.handleDarkGreenCloneHit(clone.image.x, clone.image.y);
            return;
        }

        // Fallback mínimo.
        const scene = this.scene;
        const owner = scene.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;
        const body = scene.ball.body as Phaser.Physics.Arcade.Body;
        const direction: 1 | -1 = owner === 1 ? 1 : -1;
        const rel = Math.max(-1, Math.min(1, (scene.ball.y - clone.image.y) / (PADDLE_HEIGHT / 2)));
        const angle = rel * MAX_BOUNCE_ANGLE * 0.9;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
        const speed = Math.max(scene.currentBallSpeed, currentSpeed);
        body.setVelocity(Math.cos(angle) * speed * direction, Math.sin(angle) * speed);
        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        scene.ball.setX(clone.image.x + (direction === 1 ? edgeOffset : -edgeOffset));
        scene.iceAbilities.setLastBallHitter(owner);
        emitSparks(scene.sparkEmitter, scene.ball.x, scene.ball.y, 0x1f7a4a, 10);
        playSfx(scene, 'paddle_hit');
    }

    /** La paleta original devolvió la bola: desaparecen clones. */
    public onOriginalPaddleHit (): void
    {
        this.clearClones();
    }

    public clearClones (): void
    {
        for (let i = this.clones.length - 1; i >= 0; i--) {
            this.destroyClone(this.clones[i]);
        }
    }

    private destroyClone (clone: CloneItem): void
    {
        const idx = this.clones.indexOf(clone);
        if (idx >= 0) this.clones.splice(idx, 1);

        this.scene.tweens.killTweensOf(clone.image);
        clone.aura.clear();
        clone.image.destroy();
    }

    public resetRound (): void
    {
        this.spawnAccumulator = 0;
        this.clearClones();
    }

    public destroy (): void
    {
        this.clearClones();
    }
}
