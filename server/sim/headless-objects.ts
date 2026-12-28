import { GAME_HEIGHT, PADDLE_HEIGHT, PADDLE_WIDTH } from '../../src/game/config/gameplay';

export class HeadlessVec2 {
    constructor(public x = 0, public y = 0) {}
    set(x: number, y: number): this { this.x = x; this.y = y; return this; }
    copy(other: { x: number; y: number }): this { this.x = other.x; this.y = other.y; return this; }
    length(): number { return Math.hypot(this.x, this.y); }
}

export class HeadlessBody {
    velocity = new HeadlessVec2(0, 0);
    maxVelocity = new HeadlessVec2(10000, 10000);
    position = new HeadlessVec2(0, 0);
    prev = new HeadlessVec2(0, 0);
    bounce = new HeadlessVec2(0, 0);
    width = PADDLE_WIDTH;
    height = PADDLE_HEIGHT;
    halfWidth = PADDLE_WIDTH / 2;
    halfHeight = PADDLE_HEIGHT / 2;
    isCircle = false;
    radius = 0;
    enable = true;
    immovable = false;
    collideWorldBounds = false;
    allowGravity = false;
    blocked = { none: true, up: false, down: false, left: false, right: false };

    constructor(public gameObject: HeadlessGameObject) {
        this.updateFromGameObject();
    }

    setVelocity(x: number, y = x): this { this.velocity.set(x, y); return this; }
    setVelocityX(x: number): this { this.velocity.x = x; return this; }
    setVelocityY(y: number): this { this.velocity.y = y; return this; }
    setMaxVelocity(x: number, y = x): this { this.maxVelocity.set(x, y); return this; }
    setBounce(x: number, y = x): this { this.bounce.set(x, y); return this; }
    setAllowGravity(v: boolean): this { this.allowGravity = v; return this; }
    setImmovable(v: boolean): this { this.immovable = v; return this; }
    setCollideWorldBounds(v: boolean): this { this.collideWorldBounds = v; return this; }
    setEnable(v: boolean): this { this.enable = v; return this; }
    stop(): this { this.velocity.set(0, 0); return this; }

    setSize(w: number, h: number, center = true): this {
        this.width = w;
        this.height = h;
        this.halfWidth = w / 2;
        this.halfHeight = h / 2;
        if (center) this.updateFromGameObject();
        return this;
    }

    setCircle(radius: number, _offsetX?: number, _offsetY?: number): this {
        this.isCircle = true;
        this.radius = radius;
        this.width = radius * 2;
        this.height = radius * 2;
        this.halfWidth = radius;
        this.halfHeight = radius;
        this.updateFromGameObject();
        return this;
    }

    reset(x: number, y: number): this {
        this.gameObject.x = x;
        this.gameObject.y = y;
        this.velocity.set(0, 0);
        this.updateFromGameObject();
        this.prev.copy(this.position);
        return this;
    }

    updateFromGameObject(): this {
        this.position.x = this.gameObject.x - this.halfWidth;
        this.position.y = this.gameObject.y - this.halfHeight;
        return this;
    }
}

export class HeadlessGameObject {
    public x: number;
    public y: number;
    public visible = true;
    public active = true;
    public alpha = 1;
    public tintTopLeft = 0xffffff;
    public blendMode = 0;
    public scaleX = 1;
    public scaleY = 1;
    public rotation = 0;
    public angle = 0;
    public depth = 0;
    public width = 0;
    public height = 0;
    public displayWidth = 0;
    public displayHeight = 0;
    public text = '';
    public style: { color: string; fontFamily?: string; fontSize?: number } = { color: '#888888' };
    public texture = { key: '' };
    public body: HeadlessBody | null = null;
    private readonly dataMap = new Map<string, unknown>();

    constructor(x = 0, y = 0, textureKey = '') {
        this.x = x;
        this.y = y;
        this.texture.key = textureKey;
    }

    setPosition(x: number, y = x): this { this.x = x; this.y = y; this.body?.updateFromGameObject(); return this; }
    setX(x: number): this { this.x = x; this.body?.updateFromGameObject(); return this; }
    setY(y: number): this { this.y = y; this.body?.updateFromGameObject(); return this; }
    setVisible(v: boolean): this { this.visible = v; return this; }
    setActive(v: boolean): this { this.active = v; return this; }
    setAlpha(v: number): this { this.alpha = v; return this; }
    setTint(color: number): this { this.tintTopLeft = color & 0xffffff; return this; }
    clearTint(): this { this.tintTopLeft = 0xffffff; return this; }
    setBlendMode(mode: number): this { this.blendMode = mode; return this; }
    setScale(x: number, y = x): this { this.scaleX = x; this.scaleY = y; return this; }
    setOrigin(_x: number, _y?: number): this { return this; }
    setDepth(d: number): this { this.depth = d; return this; }
    setRotation(r: number): this { this.rotation = r; return this; }
    setAngle(a: number): this { this.angle = a; return this; }
    setSize(w: number, h: number): this { this.width = w; this.height = h; return this; }
    setDisplaySize(w: number, h: number): this { this.displayWidth = w; this.displayHeight = h; return this; }
    setTexture(key: string): this { this.texture.key = key; return this; }
    setText(val: string | string[]): this { this.text = Array.isArray(val) ? val.join('\n') : String(val); return this; }
    setColor(c: string): this { this.style.color = c; return this; }
    setFontSize(s: number): this { this.style.fontSize = s; return this; }
    setFontFamily(f: string): this { this.style.fontFamily = f; return this; }
    setStrokeStyle(_w: number, _c?: number, _a?: number): this { return this; }
    setFillStyle(_c: number, _a?: number): this { return this; }
    setInteractive(_opts?: unknown): this { return this; }
    setData(key: string, val: unknown): this { this.dataMap.set(key, val); return this; }
    getData(key: string): unknown { return this.dataMap.get(key); }
    on(_ev: string, _fn: unknown, _ctx?: unknown): this { return this; }
    once(_ev: string, _fn: unknown, _ctx?: unknown): this { return this; }
    off(_ev: string, _fn?: unknown, _ctx?: unknown): this { return this; }
    add(_child: unknown): this { return this; }
    remove(_child: unknown): this { return this; }
    clear(): this { return this; }
    lineStyle(_w: number, _c?: number, _a?: number): this { return this; }
    fillStyle(_c: number, _a?: number): this { return this; }
    fillCircle(_x: number, _y: number, _r: number): this { return this; }
    strokeCircle(_x: number, _y: number, _r: number): this { return this; }
    fillEllipse(_x: number, _y: number, _w: number, _h: number): this { return this; }
    strokeEllipse(_x: number, _y: number, _w: number, _h: number): this { return this; }
    fillRect(_x: number, _y: number, _w: number, _h: number): this { return this; }
    strokeRect(_x: number, _y: number, _w: number, _h: number): this { return this; }
    fillRoundedRect(_x: number, _y: number, _w: number, _h: number, _r?: number): this { return this; }
    strokeRoundedRect(_x: number, _y: number, _w: number, _h: number, _r?: number): this { return this; }
    beginPath(): this { return this; }
    moveTo(_x: number, _y: number): this { return this; }
    lineTo(_x: number, _y: number): this { return this; }
    closePath(): this { return this; }
    strokePath(): this { return this; }
    fillPath(): this { return this; }
    fillPoints(_p: unknown, _c?: boolean): this { return this; }
    strokePoints(_p: unknown, _c?: boolean): this { return this; }
    lineBetween(_x1: number, _y1: number, _x2: number, _y2: number): this { return this; }
    strokeTriangle(_x1: number, _y1: number, _x2: number, _y2: number, _x3: number, _y3: number): this { return this; }
    fillTriangle(_x1: number, _y1: number, _x2: number, _y2: number, _x3: number, _y3: number): this { return this; }
    generateTexture(_key: string, _w?: number, _h?: number): this { return this; }
    setAlphaTopLeft(): this { return this; }
    setPipeline(): this { return this; }
    setCrop(): this { return this; }
    setMask(): this { return this; }
    destroy(): void { this.active = false; this.visible = false; }
}

interface ColliderEntry {
    a: HeadlessGameObject;
    b: HeadlessGameObject;
    onCollide: (a: HeadlessGameObject, b: HeadlessGameObject) => void;
    processCallback?: (a: HeadlessGameObject, b: HeadlessGameObject) => boolean;
    cooldownMs: number;
}

export class HeadlessPhysicsWorld {
    public isPaused = false;
    private readonly bodies = new Set<HeadlessBody>();
    private readonly colliders: ColliderEntry[] = [];

    public pause(): void { this.isPaused = true; }
    public resume(): void { this.isPaused = false; }

    public registerBody(obj: HeadlessGameObject): HeadlessBody {
        const body = new HeadlessBody(obj);
        obj.body = body;
        this.bodies.add(body);
        return body;
    }

    public addCollider(
        a: HeadlessGameObject,
        b: HeadlessGameObject,
        onCollide: (a: HeadlessGameObject, b: HeadlessGameObject) => void,
        processCallback?: (a: HeadlessGameObject, b: HeadlessGameObject) => boolean
    ): ColliderEntry {
        const entry: ColliderEntry = { a, b, onCollide, processCallback, cooldownMs: 0 };
        this.colliders.push(entry);
        return entry;
    }

    public step(deltaMs: number): void {
        if (this.isPaused) return;
        const dt = deltaMs / 1000;

        for (const body of this.bodies) {
            if (!body.enable || !body.gameObject.active) continue;
            body.prev.copy(body.position);
            const vx = Math.max(-body.maxVelocity.x, Math.min(body.maxVelocity.x, body.velocity.x));
            const vy = Math.max(-body.maxVelocity.y, Math.min(body.maxVelocity.y, body.velocity.y));
            body.gameObject.x += vx * dt;
            body.gameObject.y += vy * dt;

            if (body.collideWorldBounds) {
                const minY = body.halfHeight;
                const maxY = GAME_HEIGHT - body.halfHeight;
                if (body.gameObject.y < minY) body.gameObject.y = minY;
                else if (body.gameObject.y > maxY) body.gameObject.y = maxY;
            }
            body.updateFromGameObject();
        }

        for (const col of this.colliders) {
            if (col.cooldownMs > 0) col.cooldownMs = Math.max(0, col.cooldownMs - deltaMs);
            const ba = col.a.body;
            const bb = col.b.body;
            if (!ba || !bb || !ba.enable || !bb.enable || !col.a.active || !col.b.active) continue;
            if (col.cooldownMs > 0) continue;

            if (this.sweptOverlap(col.a, ba, col.b, bb)) {
                if (col.processCallback && !col.processCallback(col.a, col.b)) continue;
                col.cooldownMs = 55;
                col.onCollide(col.a, col.b);
            }
        }
    }

    private sweptOverlap(a: HeadlessGameObject, ba: HeadlessBody, b: HeadlessGameObject, bb: HeadlessBody): boolean {
        const minX = b.x - bb.halfWidth - ba.halfWidth;
        const maxX = b.x + bb.halfWidth + ba.halfWidth;
        const minY = b.y - bb.halfHeight - ba.halfHeight;
        const maxY = b.y + bb.halfHeight + ba.halfHeight;

        const prevCx = ba.prev.x + ba.halfWidth;
        const prevCy = ba.prev.y + ba.halfHeight;
        const currCx = a.x;
        const currCy = a.y;

        if (currCx >= minX && currCx <= maxX && currCy >= minY && currCy <= maxY) return true;

        const dx = currCx - prevCx;
        const dy = currCy - prevCy;
        let t0 = 0;
        let t1 = 1;
        const checks: Array<[number, number]> = [[-dx, prevCx - minX], [dx, maxX - prevCx], [-dy, prevCy - minY], [dy, maxY - prevCy]];
        for (const [p, q] of checks) {
            if (p === 0) {
                if (q < 0) return false;
            } else {
                const r = q / p;
                if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
                else { if (r < t0) return false; if (r < t1) t1 = r; }
            }
        }
        return t0 <= t1;
    }
}

export interface HeadlessTimerEvent {
    remainingMs: number;
    callback: () => void;
    cancelled: boolean;
    remove(_dispatch?: boolean): void;
}

export class HeadlessTime {
    public now = 0;
    public paused = false;
    private readonly timers: HeadlessTimerEvent[] = [];

    public delayedCall(delayMs: number, callback: () => void): HeadlessTimerEvent {
        const evt: HeadlessTimerEvent = {
            remainingMs: delayMs,
            callback,
            cancelled: false,
            remove() { this.cancelled = true; },
        };
        this.timers.push(evt);
        return evt;
    }

    public step(deltaMs: number): void {
        this.now += deltaMs;
        if (this.paused) return;
        for (let i = this.timers.length - 1; i >= 0; i--) {
            const t = this.timers[i];
            if (t.cancelled) { this.timers.splice(i, 1); continue; }
            t.remainingMs -= deltaMs;
            if (t.remainingMs <= 0) {
                this.timers.splice(i, 1);
                t.callback();
            }
        }
    }

    public clear(): void { this.timers.length = 0; }
}

export class HeadlessTweens {
    public paused = false;
    public add(config?: { onComplete?: () => void }): { stop(): void } {
        config?.onComplete?.();
        return { stop() {} };
    }
    public killTweensOf(_target: unknown): void {}
    public pauseAll(): void { this.paused = true; }
    public resumeAll(): void { this.paused = false; }
}
