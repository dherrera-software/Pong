import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import {
    BALL_MAX_SPEED,
    BALL_RADIUS,
    GAME_HEIGHT,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import {
    EntakuVisuals,
    evalEntakuCurve,
    type EntakuLatticeCurve
} from '../../effects/entaku-visuals';

const ENTAKU_CHARGE_DURATION_MS = 220;

/**
 * Controlador de "Entaku Shot" y Star Bible (paleta dorada).
 *
 * - Star Bible: +30% pasivo a la velocidad de la paleta (aplicado en InputController)
 *   y +30% de velocidad a los tiros normales de la paleta dorada.
 * - Entaku Shot: se arma en golpes de peloteo (no en saque);
 *   al rebotar en la pared pasada la línea anticipada:
 *   1) Carga brevemente en la pared con el anillo giratorio de bolas fantasma.
 *   2) Dispara el vórtice espiral y construye la malla de 8 curvas doradas.
 *   3) La pelota viaja por una de las 8 curvas al azar; la malla permanece dibujada
 *      hasta que el rival devuelva la bola (o termine el punto).
 */
export class EntakuController
{
    private readonly visuals: EntakuVisuals;
    private maxVelocityRaised = false;
    private charging = false;
    private launched = false;
    private chargeMs = 0;
    private flightMs = 0;
    private flightDurationMs = 450;
    private originX = 0;
    private originY = 0;
    private launchSpeed = 700;
    private launchVx = 0;
    private launchVy = 0;
    private chosenCurve: EntakuLatticeCurve | null = null;

    constructor(private readonly scene: GameScene) {
        this.visuals = new EntakuVisuals(scene);
    }

    /**
     * Evalúa el golpe de paleta para Star Bible (+30% tiro normal) y arma
     * Entaku Shot si corresponde. Aquí también se limpia la malla al ser devuelta la bola.
     */
    public onPaddleHit(
        player: 1 | 2,
        isServeHit: boolean,
        currentSpeed: number,
        maxSpeed: number
    ): number {
        const s = this.scene;
        const isGoldHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'gold'
            && s.entakuAbilities.isEntakuPlayer(player);

        s.entakuAbilities.endShot();
        this.stopVisual();

        if (!isGoldHitter) {
            return currentSpeed;
        }

        if (!isServeHit) {
            s.entakuAbilities.armEntaku(player);
        }

        return Math.min(maxSpeed, currentSpeed * (1 + ABILITIES.GOLD.SHOT_SPEED_BOOST_STAR_BIBLE));
    }

    /**
     * Al rebotar en pared: si Entaku estaba armado, inicia la breve carga del giro
     * en la pared. Si ya está lanzado, la malla NO se cancela: permanece hasta la devolución.
     */
    public onWallBounce(body: Phaser.Physics.Arcade.Body, top: boolean): void {
        const s = this.scene;
        if (s.serveInFlight) {
            s.entakuAbilities.endShot();
            this.stopVisual();
            return;
        }

        if (s.entakuAbilities.isEntakuArmed()) {
            const owner = s.entakuAbilities.getEntakuOwner();
            const pastMidfield = owner === 1
                ? s.ball.x >= ABILITIES.GOLD.ENTAKU_ACTIVATION_X_P1
                : owner === 2
                    ? s.ball.x <= ABILITIES.GOLD.ENTAKU_ACTIVATION_X_P2
                    : false;
            if (!pastMidfield) {
                return;
            }
            if (s.entakuAbilities.activateEntaku(body.velocity.x, body.velocity.y)) {
                this.raiseMaxVelocity(body);
                s.ball.y = top ? BALL_RADIUS + 2 : GAME_HEIGHT - BALL_RADIUS - 2;
                body.updateFromGameObject();

                const base = s.entakuAbilities.getEntakuBase();
                const cfg = ABILITIES.GOLD;
                this.launchSpeed = Math.min(
                    base.speed * (1 + cfg.ENTAKU_SPEED_BOOST),
                    cfg.ENTAKU_MAX_FORWARD_SPEED
                );
                const dx = base.vx / base.speed;
                const dy = base.vy / base.speed;
                this.launchVx = dx * this.launchSpeed;
                this.launchVy = dy * this.launchSpeed;

                this.charging = true;
                this.launched = false;
                this.chargeMs = 0;
                this.flightMs = 0;
                this.chosenCurve = null;
                this.originX = s.ball.x;
                this.originY = s.ball.y;
                body.setVelocity(0, 0);
                this.visuals.startCharge(s.ball.x, s.ball.y);
                s.emitOnlineFx({ type: 'entaku_charge', x: s.ball.x, y: s.ball.y });
            }
        }
    }

    /** Actualiza la carga breve y el recorrido por la curva elegida de la malla. */
    public update(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown) {
            this.stopVisual();
            return;
        }

        if (s.serveInFlight) {
            if (s.entakuAbilities.isEntakuActive() || s.entakuAbilities.isEntakuArmed()) {
                s.entakuAbilities.endShot();
            }
            this.stopVisual();
            return;
        }

        if (!s.entakuAbilities.isEntakuActive()) {
            this.charging = false;
            this.launched = false;
            this.restoreMaxVelocity();
            this.visuals.update(delta, 'idle', s.ball.x, s.ball.y);
            return;
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;

        if (this.charging) {
            this.chargeMs += delta;
            body.setVelocity(0, 0);
            if (this.chargeMs < ENTAKU_CHARGE_DURATION_MS) {
                this.visuals.update(
                    delta,
                    'charging',
                    s.ball.x,
                    s.ball.y,
                    this.chargeMs / ENTAKU_CHARGE_DURATION_MS
                );
                return;
            }

            // Fin de la carga: generar malla fija y elegir una de sus 8 curvas al azar.
            this.charging = false;
            this.launched = true;
            this.flightMs = 0;
            this.originX = s.ball.x;
            this.originY = s.ball.y;
            const curves = this.visuals.triggerLaunch(s.ball.x, s.ball.y, this.launchVx, this.launchVy);
            s.emitOnlineFx({
                type: 'entaku_launch',
                x: s.ball.x,
                y: s.ball.y,
                dir: this.launchVx >= 0 ? 1 : -1,
                vx: this.launchVx,
                vy: this.launchVy,
            });
            this.chosenCurve = curves[Math.floor(Math.random() * curves.length)] ?? null;

            const approxLen = this.chosenCurve ? this.estimateCurveLength(this.chosenCurve) : 400;
            this.flightDurationMs = Math.max(260, (approxLen / Math.max(200, this.launchSpeed)) * 1000);
            this.visuals.update(delta, 'launched', s.ball.x, s.ball.y, 1, 0.08);
            return;
        }

        if (this.launched && this.chosenCurve) {
            this.flightMs += delta;
            const t = Math.min(1, this.flightMs / this.flightDurationMs);
            const dtSec = Math.max(0.001, delta / 1000);

            if (t < 1) {
                const target = evalEntakuCurve(this.chosenCurve, t);
                body.setVelocity((target.x - s.ball.x) / dtSec, (target.y - s.ball.y) / dtSec);
            } else {
                // Al llegar al extremo de la curva, continúa con la tangente final hacia la paleta.
                const prev = evalEntakuCurve(this.chosenCurve, 0.94);
                const end = evalEntakuCurve(this.chosenCurve, 1);
                const tx = end.x - prev.x;
                const ty = end.y - prev.y;
                const mag = Math.hypot(tx, ty) || 1;
                body.setVelocity((tx / mag) * this.launchSpeed, (ty / mag) * this.launchSpeed);
            }

            this.visuals.update(delta, 'launched', s.ball.x, s.ball.y, 1, t);
        }
    }

    private estimateCurveLength(curve: EntakuLatticeCurve): number {
        let len = 0;
        let prev = evalEntakuCurve(curve, 0);
        const steps = 12;
        for (let i = 1; i <= steps; i++) {
            const cur = evalEntakuCurve(curve, i / steps);
            len += Math.hypot(cur.x - prev.x, cur.y - prev.y);
            prev = cur;
        }
        return len;
    }

    private raiseMaxVelocity(body: Phaser.Physics.Arcade.Body): void {
        if (this.maxVelocityRaised) return;
        const max = ABILITIES.GOLD.ENTAKU_MAX_VELOCITY;
        body.setMaxVelocity(max, max);
        this.maxVelocityRaised = true;
    }

    private restoreMaxVelocity(): void {
        if (!this.maxVelocityRaised) return;
        const body = this.scene.ball.body as Phaser.Physics.Arcade.Body;
        const maxSpeed = this.scene.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
        this.maxVelocityRaised = false;
    }

    private stopVisual(): void {
        if (this.charging || this.launched) {
            this.scene.emitOnlineFx({ type: 'entaku_clear' });
        }
        this.charging = false;
        this.launched = false;
        this.chargeMs = 0;
        this.flightMs = 0;
        this.chosenCurve = null;
        this.restoreMaxVelocity();
        this.visuals.clear();
    }

    public getVisualState(): {
        phase: 'charging' | 'launched';
        originX: number;
        originY: number;
        vx: number;
        vy: number;
        chargeProgress: number;
        flightProgress: number;
    } | null {
        if (this.charging) {
            return {
                phase: 'charging',
                originX: this.originX,
                originY: this.originY,
                vx: this.launchVx,
                vy: this.launchVy,
                chargeProgress: Math.max(0, Math.min(1, this.chargeMs / ENTAKU_CHARGE_DURATION_MS)),
                flightProgress: 0,
            };
        }
        if (this.launched) {
            return {
                phase: 'launched',
                originX: this.originX,
                originY: this.originY,
                vx: this.launchVx,
                vy: this.launchVy,
                chargeProgress: 1,
                flightProgress: Math.max(0, Math.min(1, this.flightMs / Math.max(1, this.flightDurationMs))),
            };
        }
        return null;
    }

    public destroy(): void {
        this.visuals.destroy();
    }

    public clearEffects(): void {
        this.stopVisual();
    }

    public resetRound(): void {
        this.stopVisual();
    }
}
