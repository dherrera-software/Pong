import {
    BALL_RADIUS,
    GAME_HEIGHT,
    GAME_WIDTH,
    MAX_BOUNCE_ANGLE,
    PADDLE_HEIGHT,
    PADDLE_MARGIN,
    PADDLE_WIDTH,
} from '../config/gameplay';
import type { GameSnapshotPayload } from './client';

const MIN_Y = BALL_RADIUS;
const MAX_Y = GAME_HEIGHT - BALL_RADIUS;
const MIN_X = PADDLE_MARGIN + PADDLE_WIDTH / 2 + BALL_RADIUS;
const MAX_X = GAME_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH / 2 - BALL_RADIUS;
const MAX_LEAD_SEC = 0.075;
const PADDLE_HIT_PAD = 6;

/**
 * Extrapolación por velocidad con predicción visual de rebote en paletas y
 * suavizado independiente del framerate (tanto en vuelo lineal como en tiros curvos).
 */
export class GuestBallInterpolator {
    private vx = 0;
    private vy = 0;
    private targetX = GAME_WIDTH / 2;
    private targetY = GAME_HEIGHT / 2;
    private errX = 0;
    private errY = 0;
    private initialized = false;

    private isLinearFlight(snap: GameSnapshotPayload): boolean {
        return !snap.isServing
            && !snap.paused
            && !snap.countdown.active
            && !snap.flags.habuActive
            && !snap.flags.entakuActive
            && !snap.flags.zeroShikiActive
            && !snap.flags.raiActive;
    }

    private advanceLinear(
        x: number,
        y: number,
        vx: number,
        vy: number,
        dtSec: number,
        leftPaddleY: number,
        rightPaddleY: number
    ): { x: number; y: number; vx: number; vy: number } {
        let nx = x + vx * dtSec;
        let ny = y + vy * dtSec;
        let nvx = vx;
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

        const halfHit = PADDLE_HEIGHT / 2 + BALL_RADIUS + PADDLE_HIT_PAD;
        const speed = Math.hypot(nvx, nvy);

        if (nvx < 0 && nx < MIN_X) {
            if (Math.abs(ny - leftPaddleY) <= halfHit) {
                nx = MIN_X + (MIN_X - nx);
                const rel = Math.max(-1, Math.min(1, (ny - leftPaddleY) / (PADDLE_HEIGHT / 2)));
                const angle = rel * MAX_BOUNCE_ANGLE;
                nvx = Math.max(120, Math.cos(angle) * speed);
                nvy = Math.sin(angle) * speed;
            } else if (nx < BALL_RADIUS) {
                nx = BALL_RADIUS;
            }
        } else if (nvx > 0 && nx > MAX_X) {
            if (Math.abs(ny - rightPaddleY) <= halfHit) {
                nx = MAX_X - (nx - MAX_X);
                const rel = Math.max(-1, Math.min(1, (ny - rightPaddleY) / (PADDLE_HEIGHT / 2)));
                const angle = rel * MAX_BOUNCE_ANGLE;
                nvx = -Math.max(120, Math.cos(angle) * speed);
                nvy = Math.sin(angle) * speed;
            } else if (nx > GAME_WIDTH - BALL_RADIUS) {
                nx = GAME_WIDTH - BALL_RADIUS;
            }
        }

        return { x: nx, y: ny, vx: nvx, vy: nvy };
    }

    public onSnapshot(
        snap: GameSnapshotPayload,
        rttMs: number,
        ball: Phaser.Physics.Arcade.Image,
        leftPaddleY: number,
        rightPaddleY: number
    ): void {
        const vxSign = Math.sign(snap.ball.vx);
        const linear = this.isLinearFlight(snap);

        let nextX = snap.ball.x;
        let nextY = snap.ball.y;
        let nextVx = snap.ball.vx;
        let nextVy = snap.ball.vy;

        if (linear) {
            const leadSec = Math.max(0, Math.min(MAX_LEAD_SEC, (rttMs * 0.5) / 1000));
            const projected = this.advanceLinear(
                snap.ball.x,
                snap.ball.y,
                snap.ball.vx,
                snap.ball.vy,
                leadSec,
                leftPaddleY,
                rightPaddleY
            );
            nextX = projected.x;
            nextY = projected.y;
            nextVx = projected.vx;
            nextVy = projected.vy;
        }

        const predVxSign = Math.sign(this.vx);
        const vxMismatch = predVxSign !== 0 && vxSign !== 0 && vxSign !== predVxSign;
        const dist = Math.hypot(nextX - ball.x, nextY - ball.y);
        const hardSnap = !this.initialized
            || Boolean(snap.ball.snap)
            || snap.isServing
            || snap.countdown.active
            || snap.paused
            || dist > 160
            || (vxMismatch && dist > 90 && !snap.flags.habuActive);

        this.vx = nextVx;
        this.vy = nextVy;
        this.targetX = nextX;
        this.targetY = nextY;
        this.initialized = true;

        if (hardSnap) {
            this.errX = 0;
            this.errY = 0;
            ball.setPosition(nextX, nextY);
        } else if (linear) {
            this.errX = nextX - ball.x;
            this.errY = nextY - ball.y;
        }
    }

    public step(
        ball: Phaser.Physics.Arcade.Image,
        deltaMs: number,
        snap: GameSnapshotPayload,
        leftPaddleY: number,
        rightPaddleY: number
    ): void {
        if (snap.isServing || snap.paused || snap.countdown.active) {
            this.errX = 0;
            this.errY = 0;
            ball.setPosition(this.targetX, this.targetY);
            return;
        }

        if (!this.isLinearFlight(snap)) {
            this.errX = 0;
            this.errY = 0;
            const tau = (snap.flags.habuActive || snap.flags.entakuActive) ? 8 : 22;
            const glide = 1 - Math.exp(-deltaMs / tau);
            ball.setPosition(
                ball.x + (this.targetX - ball.x) * glide,
                ball.y + (this.targetY - ball.y) * glide
            );
            return;
        }

        const dtSec = Math.min(0.05, Math.max(0, deltaMs / 1000));
        const moved = this.advanceLinear(ball.x, ball.y, this.vx, this.vy, dtSec, leftPaddleY, rightPaddleY);
        this.vx = moved.vx;
        this.vy = moved.vy;

        const alpha = 1 - Math.exp(-deltaMs / 35);
        const corrX = this.errX * alpha;
        const corrY = this.errY * alpha;
        this.errX -= corrX;
        this.errY -= corrY;

        let nx = moved.x + corrX;
        let ny = moved.y + corrY;
        if (nx < BALL_RADIUS) nx = BALL_RADIUS;
        else if (nx > GAME_WIDTH - BALL_RADIUS) nx = GAME_WIDTH - BALL_RADIUS;
        if (ny < MIN_Y) ny = MIN_Y;
        else if (ny > MAX_Y) ny = MAX_Y;

        ball.setPosition(nx, ny);
    }
}
