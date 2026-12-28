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
 * - Clone Technique: cada vez que el rival golpea la bola aparece 1 clon
 *   aleatorio en nuestro lado (2 tras DOUBLE_CLONE_AFTER_MS). Al devolver la
 *   paleta original se limpian todos y, tras ECHO_CLONE_AFTER_MS, se genera
 *   uno nuevo a la altura de nuestra paleta (X aleatoria en nuestro campo).
 *   Todo clon guarda CLONE_MIN_GAP de separacion (en X o en Y) respecto a los
 *   demas clones y a la paleta original. Desaparece al golpear la bola o al
 *   devolver la paleta original.
 */
export class DarkGreenController
{
    private readonly clones: CloneItem[] = [];
    private prevBallX: number | null = null;
    private prevBallY: number | null = null;

    constructor (private readonly scene: GameScene) {}

    /** El rival golpeo: 1 clon aleatorio, o 2 cuando ya pasaron 40 segundos. */
    public spawnCloneOnOpponentHit (): void
    {
        const s = this.scene;
        const count = s.elapsedMs >= ABILITIES.DARK_GREEN.DOUBLE_CLONE_AFTER_MS ? 2 : 1;
        for (let i = 0; i < count; i++) this.spawnClone();
    }

    /** Genera un clon en el lado del jugador verde oscuro (Y opcional). */
    private spawnClone (fixedY?: number): void
    {
        const s = this.scene;
        if (!s.darkGreenAbilities.isEnabled()) return;

        const owner = s.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;
        if (this.clones.length >= ABILITIES.DARK_GREEN.CLONE_MAX) return;

        const gap = ABILITIES.DARK_GREEN.CLONE_MIN_GAP;
        const sepX = PADDLE_WIDTH + gap;
        const sepY = PADDLE_HEIGHT + gap;
        const marginY = ABILITIES.DARK_GREEN.CLONE_MARGIN_Y;
        const centerMargin = ABILITIES.DARK_GREEN.CLONE_CENTER_MARGIN;

        const originalX = owner === 1 ? PADDLE_MARGIN : GAME_WIDTH - PADDLE_MARGIN;
        const originalY = (owner === 1 ? s.leftPaddle : s.rightPaddle).y;

        // El rango X ya garantiza la separacion horizontal minima de la paleta original.
        const rawMinX = owner === 1 ? PADDLE_MARGIN + 10 : (GAME_WIDTH / 2 + centerMargin);
        const rawMaxX = owner === 1 ? (GAME_WIDTH / 2 - centerMargin) : (GAME_WIDTH - PADDLE_MARGIN - 10);
        const minX = owner === 1 ? Math.max(rawMinX, originalX + sepX) : rawMinX;
        const maxX = owner === 1 ? rawMaxX : Math.min(rawMaxX, originalX - sepX);

        let x = 0;
        let y = 0;
        let found = false;
        for (let attempt = 0; attempt < 24; attempt++) {
            x = minX + Math.random() * Math.max(1, maxX - minX);
            y = fixedY !== undefined
                ? Math.max(marginY, Math.min(GAME_HEIGHT - marginY, fixedY))
                : marginY + Math.random() * (GAME_HEIGHT - 2 * marginY);
            if (this.hasClearance(x, y, originalX, originalY, sepX, sepY)) {
                found = true;
                break;
            }
        }
        if (!found) {
            if (fixedY !== undefined) return;
            x = minX + Math.random() * Math.max(1, maxX - minX);
            y = this.pickCloneY(marginY);
        }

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

    /** Regla de distancia: basta con estar separado en X o en Y (bordes a CLONE_MIN_GAP). */
    private hasClearance (
        x: number,
        y: number,
        originalX: number,
        originalY: number,
        sepX: number,
        sepY: number
    ): boolean
    {
        if (Math.abs(x - originalX) < sepX && Math.abs(y - originalY) < sepY) return false;
        return !this.clones.some((c) =>
            Math.abs(x - c.image.x) < sepX && Math.abs(y - c.image.y) < sepY
        );
    }

    private pickCloneY(marginY: number): number
    {
        const minY = marginY;
        const maxY = GAME_HEIGHT - marginY;
        const minGap = PADDLE_HEIGHT + ABILITIES.DARK_GREEN.CLONE_MIN_GAP; // hueco libre entre bordes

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

    /** Si la bola toca o atraviesa un clon (CCD), lo devuelve y elimina el clon. */
    public update (_delta: number): void
    {
        const s = this.scene;
        if (!s.darkGreenAbilities.isEnabled()) {
            this.prevBallX = null;
            this.prevBallY = null;
            if (this.clones.length > 0) this.clearClones();
            return;
        }
        if (s.isGameOver || s.isServing || s.isCountdown) {
            this.prevBallX = null;
            this.prevBallY = null;
            return;
        }

        const ball = s.ball;
        const bBody = ball.body as Phaser.Physics.Arcade.Body;
        const x0 = this.prevBallX ?? ball.x;
        const y0 = this.prevBallY ?? ball.y;
        const x1 = ball.x;
        const y1 = ball.y;

        let hitClone: CloneItem | null = null;
        let bestT = Infinity;
        let bestHitY = ball.y;

        for (let i = this.clones.length - 1; i >= 0; i--) {
            const clone = this.clones[i];
            clone.aura.update(clone.image, true, false, _delta);

            const hit = this.segmentIntersectsClone(x0, y0, x1, y1, clone.image.x, clone.image.y);
            if (hit && hit.t < bestT) {
                bestT = hit.t;
                bestHitY = hit.hitY;
                hitClone = clone;
            }
        }

        if (hitClone) {
            this.deflectBallFromClone(hitClone, bBody, bestHitY);
            this.destroyClone(hitClone);
        }

        this.prevBallX = ball.x;
        this.prevBallY = ball.y;
    }

    /** Intersección continua segmento-AABB expandida (evita tunneling con tiros rápidos como Habu). */
    private segmentIntersectsClone (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        cx: number,
        cy: number
    ): { t: number; hitY: number } | null
    {
        const halfW = PADDLE_WIDTH / 2 + BALL_RADIUS;
        const halfH = PADDLE_HEIGHT / 2 + BALL_RADIUS;
        const minX = cx - halfW;
        const maxX = cx + halfW;
        const minY = cy - halfH;
        const maxY = cy + halfH;

        const dx = x1 - x0;
        const dy = y1 - y0;
        let tMin = 0;
        let tMax = 1;

        if (Math.abs(dx) < 1e-6) {
            if (x0 < minX || x0 > maxX) return null;
        } else {
            let tx1 = (minX - x0) / dx;
            let tx2 = (maxX - x0) / dx;
            if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
            tMin = Math.max(tMin, tx1);
            tMax = Math.min(tMax, tx2);
            if (tMin > tMax) return null;
        }

        if (Math.abs(dy) < 1e-6) {
            if (y0 < minY || y0 > maxY) return null;
        } else {
            let ty1 = (minY - y0) / dy;
            let ty2 = (maxY - y0) / dy;
            if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
            tMin = Math.max(tMin, ty1);
            tMax = Math.min(tMax, ty2);
            if (tMin > tMax) return null;
        }

        return { t: tMin, hitY: y0 + dy * tMin };
    }

    /** Destruye un clon si una bola fantasma (p. ej. Eighth Consciousness) impacta con él. */
    public destroyCloneOnHit (x: number, y: number, radius: number = BALL_RADIUS): boolean
    {
        if (!this.scene.darkGreenAbilities.isEnabled() || this.clones.length === 0) return false;

        const halfW = PADDLE_WIDTH / 2;
        const halfH = PADDLE_HEIGHT / 2;

        for (let i = this.clones.length - 1; i >= 0; i--) {
            const clone = this.clones[i];
            const closestX = Math.max(clone.image.x - halfW, Math.min(x, clone.image.x + halfW));
            const closestY = Math.max(clone.image.y - halfH, Math.min(y, clone.image.y + halfH));
            const dx = x - closestX;
            const dy = y - closestY;
            if ((dx * dx) + (dy * dy) <= radius * radius) {
                emitSparks(this.scene.sparkEmitter, clone.image.x, clone.image.y, 0x1f7a4a, 10);
                this.scene.emitOnlineFx({ type: 'sparks', x: clone.image.x, y: clone.image.y, color: 0x1f7a4a, count: 10 });
                playSfx(this.scene, 'paddle_hit');
                this.scene.emitOnlineFx({ type: 'sfx', key: 'paddle_hit' });
                this.destroyClone(clone);
                return true;
            }
        }

        return false;
    }

    private deflectBallFromClone(clone: CloneItem, _body: Phaser.Physics.Arcade.Body, impactY?: number): void
    {
        const s = this.scene as any;
        if (s.ballPhysics && typeof s.ballPhysics.handleDarkGreenCloneHit === 'function') {
            s.ballPhysics.handleDarkGreenCloneHit(clone.image.x, clone.image.y, impactY);
            return;
        }

        // Fallback mínimo.
        const scene = this.scene;
        const owner = scene.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;
        const body = scene.ball.body as Phaser.Physics.Arcade.Body;
        const direction: 1 | -1 = owner === 1 ? 1 : -1;
        const hitY = impactY ?? scene.ball.y;
        const rel = Math.max(-1, Math.min(1, (hitY - clone.image.y) / (PADDLE_HEIGHT / 2)));
        const angle = rel * MAX_BOUNCE_ANGLE * 0.9;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
        const speed = Math.max(scene.currentBallSpeed, currentSpeed);
        body.setVelocity(Math.cos(angle) * speed * direction, Math.sin(angle) * speed);
        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        scene.ball.setPosition(clone.image.x + (direction === 1 ? edgeOffset : -edgeOffset), hitY);
        scene.iceAbilities.setLastBallHitter(owner);
        emitSparks(scene.sparkEmitter, scene.ball.x, scene.ball.y, 0x1f7a4a, 10);
        playSfx(scene, 'paddle_hit');
    }

    /** La paleta original devolvió: se limpian los clones y, pasado el tiempo, se crea uno a nuestra altura. */
    public onOriginalPaddleHit (): void
    {
        this.clearClones();

        const s = this.scene;
        if (s.elapsedMs < ABILITIES.DARK_GREEN.ECHO_CLONE_AFTER_MS) return;

        const owner = s.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;
        const paddle = owner === 1 ? s.leftPaddle : s.rightPaddle;
        this.spawnClone(paddle.y);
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

    public getCloneStates (): Array<{ x: number; y: number; owner: 1 | 2 }>
    {
        const owner = this.scene.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return [];
        return this.clones.map((c) => ({
            x: Math.round(c.image.x * 10) / 10,
            y: Math.round(c.image.y * 10) / 10,
            owner,
        }));
    }

    public resetRound (): void
    {
        this.prevBallX = null;
        this.prevBallY = null;
        this.clearClones();
    }

    public destroy (): void
    {
        this.prevBallX = null;
        this.prevBallY = null;
        this.clearClones();
    }
}
