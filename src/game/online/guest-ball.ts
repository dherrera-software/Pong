import {
    BALL_RADIUS,
    GAME_HEIGHT,
    GAME_WIDTH,
    PADDLE_MARGIN,
    PADDLE_WIDTH,
} from '../config/gameplay';
import type { GameSnapshotPayload } from './client';

const MIN_Y = BALL_RADIUS;
const MAX_Y = GAME_HEIGHT - BALL_RADIUS;
const MIN_X = PADDLE_MARGIN + PADDLE_WIDTH / 2 + BALL_RADIUS;
const MAX_X = GAME_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH / 2 - BALL_RADIUS;
const MAX_LEAD_SEC = 0.085;

/**
 * Extrapolación por velocidad con compensación de medio RTT para la pelota del Invitado.
 * Elimina el retraso visual de ~1 RTT que causaba el lerp hacia snapshots estáticos,
 * manteniendo movimiento fluido a 60/120/144 Hz sin pasarse de las paletas.
 */
export class GuestBallInterpolator {
    private vx = 0;
    private vy = 0;
    private errX = 0;
    private errY = 0;
    private lastVxSign = 0;
    private initialized = false;

    private isLinearFlight(snap: GameSnapshotPayload): boolean {
        return !snap.isServing
            && !snap.paused
            && !snap.countdown.active
            && !snap.flags.habuActive
            && !snap.flags.entakuActive
            && !snap.flags.zeroShikiActive;
    }

    private advanceLinear(x: number, y: number, vx: number, vy: number, dtSec: number): { x: number; y: number; vy: number } {
        let nx = x + vx * dtSec;
        let ny = y + vy * dtSec;
        let nvy = vy;

        if (ny < MIN_Y) {
            ny = MIN_Y + (MIN_Y - ny);
            nvy = Math.abs(nvy);
        } else if (ny > MAX_Y) {
            ny = MAX_Y - (ny - MAX_Y);
            nvy = -Math.abs(nvy);
        }

        if (ny < MIN_Y) ny = MIN_Y;
        else if (ny > MAX_Y) ny = MAX_Y;

        if (nx < MIN_X) nx = MIN_X;
        else if (nx > MAX_X) nx = MAX_X;

        return { x: nx, y: ny, vy: nvy };
    }

    public onSnapshot(
        snap: GameSnapshotPayload,
        rttMs: number,
        ball: Phaser.Physics.Arcade.Image
    ): void {
        const vxSign = Math.sign(snap.ball.vx);
        const linear = this.isLinearFlight(snap);

        let targetX = snap.ball.x;
        let targetY = snap.ball.y;
        let targetVy = snap.ball.vy;

        if (linear) {
            const leadSec = Math.max(0, Math.min(MAX_LEAD_SEC, (rttMs * 0.5) / 1000));
            const projected = this.advanceLinear(snap.ball.x, snap.ball.y, snap.ball.vx, snap.ball.vy, leadSec);
            targetX = projected.x;
            targetY = projected.y;
            targetVy = projected.vy;
        }

        const vxFlipped = this.lastVxSign !== 0 && vxSign !== 0 && vxSign !== this.lastVxSign;
        const dist = Math.hypot(targetX - ball.x, targetY - ball.y);
        const hardSnap = !this.initialized || Boolean(snap.ball.snap) || snap.isServing || snap.countdown.active || vxFlipped || dist > 140;

        this.vx = snap.ball.vx;
        this.vy = targetVy;
        this.lastVxSign = vxSign;
        this.initialized = true;

        if (hardSnap || !linear) {
            this.errX = 0;
            this.errY = 0;
            ball.setPosition(targetX, targetY);
        } else {
            this.errX = targetX - ball.x;
            this.errY = targetY - ball.y;
        }
    }

    public step(ball: Phaser.Physics.Arcade.Image, deltaMs: number, snap: GameSnapshotPayload): void {
        if (!this.isLinearFlight(snap)) {
            this.errX = 0;
            this.errY = 0;
            return;
        }

        const dtSec = Math.min(0.05, Math.max(0, deltaMs / 1000));
        const moved = this.advanceLinear(ball.x, ball.y, this.vx, this.vy, dtSec);
        this.vy = moved.vy;

        const decay = Math.min(1, deltaMs / 45);
        const corrX = this.errX * decay;
        const corrY = this.errY * decay;
        this.errX -= corrX;
        this.errY -= corrY;

        let nx = moved.x + corrX;
        let ny = moved.y + corrY;
        if (nx < MIN_X) nx = MIN_X;
        else if (nx > MAX_X) nx = MAX_X;
        if (ny < MIN_Y) ny = MIN_Y;
        else if (ny > MAX_Y) ny = MAX_Y;

        ball.setPosition(nx, ny);
    }
}
