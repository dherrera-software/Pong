import type { GameSnapshotPayload, SnapshotHabuSegment } from '../../../shared/online-protocol';
import { HabuVisuals } from '../effects/habu-visuals';

const TRAIL_STEP = 0.028;

function resolveSeg(segments: readonly SnapshotHabuSegment[], totalT: number): { seg: SnapshotHabuSegment; u: number } {
    const maxT = segments.length;
    const clamped = Math.max(0, Math.min(maxT, totalT));
    if (clamped >= maxT) {
        return { seg: segments[maxT - 1], u: 1 };
    }
    const idx = Math.floor(clamped);
    return { seg: segments[idx], u: clamped - idx };
}

export function evalHabuPoint(segments: readonly SnapshotHabuSegment[], totalT: number): { x: number; y: number } {
    const { seg, u } = resolveSeg(segments, totalT);
    const inv = 1 - u;
    const it2 = inv * inv;
    const u2 = u * u;
    return {
        x: inv * it2 * seg.p0.x + 3 * it2 * u * seg.p1.x + 3 * inv * u2 * seg.p2.x + u2 * u * seg.p3.x,
        y: inv * it2 * seg.p0.y + 3 * it2 * u * seg.p1.y + 3 * inv * u2 * seg.p2.y + u2 * u * seg.p3.y,
    };
}

export function evalHabuTangent(segments: readonly SnapshotHabuSegment[], totalT: number): { x: number; y: number } {
    const { seg, u } = resolveSeg(segments, totalT);
    const inv = 1 - u;
    const c0 = 3 * inv * inv;
    const c1 = 6 * inv * u;
    const c2 = 3 * u * u;
    return {
        x: c0 * (seg.p1.x - seg.p0.x) + c1 * (seg.p2.x - seg.p1.x) + c2 * (seg.p3.x - seg.p2.x),
        y: c0 * (seg.p1.y - seg.p0.y) + c1 * (seg.p2.y - seg.p1.y) + c2 * (seg.p3.y - seg.p2.y),
    };
}

/**
 * Reconstruye exactamente el látigo Ohabu en el cliente Online a partir de
 * los 3 tramos Bézier cúbicos enviados en `snap.habu`, evitando cortes por
 * pérdida de paquetes UDP o diferencias de framerate y alineando la pelota,
 * el óvalo dorado, `SpinServe`, `BallTrail` y los destellos de esquina.
 */
export class GuestHabuController {
    private readonly visuals: HabuVisuals;
    private activeId = -1;
    private renderedT = 0;
    private lastPushedT = 0;
    private flashedSegEnd: boolean[] = [];

    constructor(scene: Phaser.Scene) {
        this.visuals = new HabuVisuals(scene);
    }

    public isDriving(): boolean {
        return this.activeId !== -1;
    }

    public update(snap: GameSnapshotPayload, delta: number, ball: Phaser.Physics.Arcade.Image): void {
        const h = snap.habu;
        if (!h || !snap.flags.habuActive || snap.isServing || snap.countdown.active) {
            if (this.activeId !== -1) this.clear();
            return;
        }
        const segs = h.segments;
        if (segs.length === 0) return;

        if (h.id !== this.activeId) {
            this.visuals.clear();
            this.activeId = h.id;
            this.renderedT = 0;
            this.lastPushedT = 0;
            this.flashedSegEnd = segs.map(() => false);
            const start = segs[0].p0;
            this.visuals.pushTrailPoint(start.x, start.y);
            this.visuals.spawnFlash(start.x, start.y, 46);
        }

        const targetT = Math.max(0, Math.min(segs.length, h.segIndex + h.segProgress));
        if (!snap.paused) {
            const curIdx = Math.max(0, Math.min(segs.length - 1, Math.floor(this.renderedT)));
            const stepDt = delta / Math.max(1, segs[curIdx].durationMs);
            const desiredT = Math.max(
                this.renderedT,
                Math.min(segs.length, Math.max(targetT, Math.min(targetT + 0.045, this.renderedT + stepDt)))
            );

            let u = this.lastPushedT + TRAIL_STEP;
            while (u < desiredT) {
                this.checkBoundaryFlash(segs, this.lastPushedT, u);
                const pt = evalHabuPoint(segs, u);
                this.visuals.pushTrailPoint(pt.x, pt.y);
                this.lastPushedT = u;
                u += TRAIL_STEP;
            }

            if (desiredT - this.lastPushedT >= 0.008) {
                this.checkBoundaryFlash(segs, this.lastPushedT, desiredT);
                const headPt = evalHabuPoint(segs, desiredT);
                this.visuals.pushTrailPoint(headPt.x, headPt.y);
                this.lastPushedT = desiredT;
            }
            this.renderedT = desiredT;
        }

        const head = evalHabuPoint(segs, this.renderedT);
        const tan = evalHabuTangent(segs, this.renderedT);
        ball.setPosition(head.x, head.y);

        const hasTan = Math.hypot(tan.x, tan.y) > 1e-3;
        const vx = hasTan ? tan.x : snap.ball.vx;
        const vy = hasTan ? tan.y : snap.ball.vy;
        this.visuals.update(snap.paused ? 0 : delta, vx, vy);
    }

    private checkBoundaryFlash(segs: readonly SnapshotHabuSegment[], fromT: number, toT: number): void {
        for (let b = 1; b < segs.length; b++) {
            if (fromT < b && toT >= b && !this.flashedSegEnd[b - 1] && segs[b - 1].flashAtEnd) {
                this.flashedSegEnd[b - 1] = true;
                this.visuals.spawnFlash(segs[b - 1].p3.x, segs[b - 1].p3.y, 44);
            }
        }
    }

    public spawnFallbackFlash(x: number, y: number, radius: number): void {
        if (!this.isDriving()) {
            this.visuals.spawnFlash(x, y, radius);
        }
    }

    public clear(): void {
        this.activeId = -1;
        this.renderedT = 0;
        this.lastPushedT = 0;
        this.flashedSegEnd = [];
        this.visuals.clear();
    }

    public destroy(): void {
        this.activeId = -1;
        this.visuals.destroy();
    }
}
