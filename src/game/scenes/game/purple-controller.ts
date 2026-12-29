import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    BALL_MAX_SPEED,
    BALL_RADIUS,
    GAME_HEIGHT,
    GAME_WIDTH,
    PADDLE_MARGIN,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import { HabuVisuals } from '../../effects/habu-visuals';
import { BigBangVisuals, type BigBangBurstKind } from '../../effects/big-bang-visuals';

interface Vec2 {
    x: number;
    y: number;
}

export interface WhipSegment {
    p0: Vec2;
    p1: Vec2;
    p2: Vec2;
    p3: Vec2;
    durationMs: number;
    flashAtEnd: boolean;
}

/**
 * Controlador del Habu (paleta morada).
 *
 * Al cruzar la mitad del campo, construye una trayectoria de látigo en 3 tramos
 * (Bézier cúbicos encadenados) con bucles que se cruzan hacia atrás y giros en
 * horquilla con destellos estelares en cada vértice, igual que el Ohabu del anime.
 */
export class PurpleController {
    private readonly visuals: HabuVisuals;
    private readonly bigBangVisuals: BigBangVisuals;
    private bigBangBoosted = false;
    private maxVelocityRaised = false;
    private segments: WhipSegment[] = [];
    private segIndex = 0;
    private segElapsedMs = 0;
    private habuId = 0;
    private exitVx = 400;
    private exitVy = 0;

    constructor(private readonly scene: GameScene) {
        this.visuals = new HabuVisuals(scene);
        this.bigBangVisuals = new BigBangVisuals(scene);
    }

    public isBigBangBoosted(): boolean {
        return this.bigBangBoosted && this.scene.purpleAbilities.isBigBangActive();
    }

    public playBigBangBurst(x: number, y: number, vx: number, vy: number, kind: BigBangBurstKind): void {
        if (kind === 'launch') this.bigBangBoosted = false;
        else if (kind === 'wall') this.bigBangBoosted = true;
        else if (kind === 'impact') this.bigBangBoosted = false;
        this.bigBangVisuals.playBurst(x, y, vx, vy, kind);
        this.scene.emitOnlineFx({ type: 'big_bang_burst', x, y, vx, vy, kind });
    }

    /**
     * Habu: se arma al golpear en peloteo y se activa al cruzar la mitad del campo.
     */
    public updateHabu(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown) {
            this.bigBangBoosted = false;
            this.bigBangVisuals.clear();
            this.stopVisual();
            return;
        }

        const bbBody = s.ball.body as Phaser.Physics.Arcade.Body;
        const bbActive = s.purpleAbilities.isBigBangActive() && s.ball.visible;
        if (!bbActive) this.bigBangBoosted = false;
        this.bigBangVisuals.update(
            delta,
            bbActive,
            s.ball.x,
            s.ball.y,
            bbBody.velocity.x,
            bbBody.velocity.y,
            this.bigBangBoosted
        );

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
            const forwardDir: 1 | -1 = base.vx >= 0 ? 1 : -1;
            const initialSign = this.pickInitialSign(s.ball.y, base.vy);

            this.segments = this.buildOhabuPath(s.ball.x, s.ball.y, forwardDir, initialSign, base.speed);
            this.segIndex = 0;
            this.segElapsedMs = 0;
            this.habuId += 1;

            this.visuals.clear();
            this.visuals.pushTrailPoint(s.ball.x, s.ball.y);
            this.visuals.spawnFlash(s.ball.x, s.ball.y, 46);
            s.emitOnlineFx({ type: 'habu_flash', x: s.ball.x, y: s.ball.y, radius: 46 });
        }

        if (!s.purpleAbilities.isHabuActive()) {
            this.stopVisual();
            return;
        }

        const base = s.purpleAbilities.getHabuBase();
        if (base.speed <= 0 || this.segments.length === 0) {
            this.stopVisual();
            return;
        }

        const seg = this.segments[this.segIndex];
        this.segElapsedMs += delta;
        const dtSec = Math.max(0.001, delta / 1000);

        if (this.segElapsedMs >= seg.durationMs) {
            const endPos = seg.p3;
            if (seg.flashAtEnd) {
                this.visuals.spawnFlash(endPos.x, endPos.y, 44);
                s.emitOnlineFx({ type: 'habu_flash', x: endPos.x, y: endPos.y, radius: 44 });
            }

            this.segElapsedMs = 0;
            this.segIndex += 1;

            // Al terminar el último tramo, sale disparada por la tangente final hacia el rival.
            if (this.segIndex >= this.segments.length) {
                body.setVelocity(this.exitVx, this.exitVy);
                this.visuals.pushTrailPoint(endPos.x, endPos.y);
                this.visuals.update(delta, this.exitVx, this.exitVy);
                s.purpleAbilities.endHabu();
                this.restoreMaxVelocity();
                this.segments.length = 0;
                return;
            }
        }

        const activeSeg = this.segments[this.segIndex];
        const t = Math.max(0, Math.min(1, this.segElapsedMs / activeSeg.durationMs));
        const target = this.evalCubic(activeSeg, t);

        body.setVelocity((target.x - s.ball.x) / dtSec, (target.y - s.ball.y) / dtSec);

        this.visuals.pushTrailPoint(s.ball.x, s.ball.y);
        this.visuals.update(delta, body.velocity.x, body.velocity.y);
    }

    /**
     * Construye 3 tramos curvos con bucles que retroceden sobre sí mismos y
     * quiebres en horquilla, acotados dentro de los límites de la cancha.
     */
    private buildOhabuPath(
        startX: number,
        startY: number,
        forwardDir: 1 | -1,
        sign: 1 | -1,
        baseSpeed: number
    ): WhipSegment[] {
        const minY = BALL_RADIUS + 28;
        const maxY = GAME_HEIGHT - BALL_RADIUS - 28;
        const clampY = (y: number): number => Math.max(minY, Math.min(maxY, y));
        const clampX = (x: number): number => Math.max(PADDLE_MARGIN + 18, Math.min(GAME_WIDTH - PADDLE_MARGIN - 18, x));

        const endX = forwardDir === 1 ? GAME_WIDTH - PADDLE_MARGIN : PADDLE_MARGIN;
        const span = endX - startX; // positivo para P1, negativo para P2
        const s1 = sign;
        const s2 = -sign;

        // Vértices intermedios dentro de la mitad del rival.
        const a0: Vec2 = { x: startX, y: clampY(startY) };
        const a1: Vec2 = { x: clampX(startX + span * 0.42), y: clampY(GAME_HEIGHT * 0.5 + s1 * 155) };
        const a2: Vec2 = { x: clampX(startX + span * 0.68), y: clampY(GAME_HEIGHT * 0.5 + s2 * 165) };
        const a3: Vec2 = { x: endX, y: clampY(GAME_HEIGHT * 0.5 + s1 * (45 + Math.random() * 85)) };

        // Velocidad de referencia para escalar duración de los 3 tramos (50% más lento).
        const speedFactor = Math.max(0.75, Math.min(1.4, baseSpeed / 520)) * 0.50;
        const d1 = Math.round(290 / speedFactor);
        const d2 = Math.round(280 / speedFactor);
        const d3 = Math.round(240 / speedFactor);

        const seg1: WhipSegment = {
            p0: a0,
            // Se lanza muy adelante y luego se curva HACIA ATRÁS formando un lazo abierto.
            p1: { x: clampX(startX + span * 0.78), y: clampY(a0.y + s1 * 185) },
            p2: { x: clampX(startX - span * 0.16), y: clampY(a1.y + s2 * 150) },
            p3: a1,
            durationMs: d1,
            flashAtEnd: true
        };

        const seg2: WhipSegment = {
            p0: a1,
            // Giro en horquilla brusco cruzando por encima del lazo anterior.
            p1: { x: clampX(startX + span * 0.92), y: clampY(a1.y + s2 * 220) },
            p2: { x: clampX(startX + span * 0.18), y: clampY(a2.y + s1 * 190) },
            p3: a2,
            durationMs: d2,
            flashAtEnd: true
        };

        const seg3: WhipSegment = {
            p0: a2,
            // Latigazo final rápido hacia la paleta enemiga.
            p1: { x: clampX(startX + span * 0.58), y: clampY(a2.y + s1 * 145) },
            p2: { x: clampX(startX + span * 0.86), y: clampY(a3.y + s2 * 60) },
            p3: a3,
            durationMs: d3,
            flashAtEnd: false
        };

        // Calcular tangente final hacia el rival con velocidad reducida en un 50%.
        const outSpeed = Math.min(
            baseSpeed * (1 + ABILITIES.PURPLE.HABU_SPEED_BOOST),
            ABILITIES.PURPLE.HABU_MAX_FORWARD_SPEED
        ) * 0.50;
        const tx = seg3.p3.x - seg3.p2.x;
        const ty = seg3.p3.y - seg3.p2.y;
        const mag = Math.hypot(tx, ty) || 1;
        this.exitVx = Math.max(outSpeed * 0.65, Math.abs((tx / mag) * outSpeed)) * forwardDir;
        this.exitVy = (ty / mag) * outSpeed * 0.7;

        return [seg1, seg2, seg3];
    }

    private evalCubic(seg: WhipSegment, t: number): Vec2 {
        const inv = 1 - t;
        const it2 = inv * inv;
        const t2 = t * t;
        return {
            x: inv * it2 * seg.p0.x + 3 * it2 * t * seg.p1.x + 3 * inv * t2 * seg.p2.x + t2 * t * seg.p3.x,
            y: inv * it2 * seg.p0.y + 3 * it2 * t * seg.p1.y + 3 * inv * t2 * seg.p2.y + t2 * t * seg.p3.y
        };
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

    private restoreMaxVelocity(): void {
        if (!this.maxVelocityRaised) return;
        const body = this.scene.ball?.body as Phaser.Physics.Arcade.Body | undefined;
        if (body) {
            const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
        }
        this.maxVelocityRaised = false;
    }

    private stopVisual(): void {
        if (this.segments.length > 0 || this.maxVelocityRaised) {
            this.scene.emitOnlineFx({ type: 'habu_clear' });
        }
        this.restoreMaxVelocity();
        this.segments.length = 0;
        this.segIndex = 0;
        this.segElapsedMs = 0;
        this.visuals.clear();
    }

    public getVisualState(): {
        id: number;
        segIndex: number;
        segProgress: number;
        segments: WhipSegment[];
    } | null {
        if (!this.scene.purpleAbilities.isHabuActive() || this.segments.length === 0) return null;
        const idx = Math.max(0, Math.min(this.segments.length - 1, this.segIndex));
        const seg = this.segments[idx];
        return {
            id: this.habuId,
            segIndex: idx,
            segProgress: Math.max(0, Math.min(1, this.segElapsedMs / Math.max(1, seg.durationMs))),
            segments: this.segments,
        };
    }

    public clearEffects(): void {
        this.bigBangBoosted = false;
        this.bigBangVisuals.clear();
        this.stopVisual();
    }

    public destroy(): void {
        this.bigBangBoosted = false;
        this.bigBangVisuals.destroy();
        this.stopVisual();
        this.visuals.destroy();
    }
}
