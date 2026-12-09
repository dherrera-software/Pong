import { ABILITIES } from '../config/abilities';

export interface ShatterInstance {
    x: number;
    y: number;
    time: number;
    duration: number;
    shards: Array<{
        vx: number;
        vy: number;
        rot: number;
        rotSpeed: number;
        scale: number;
        color: number;
    }>;
}

const CRYSTAL_TEX_SIZE = 72;
const CRYSTAL_TEX_CENTER = CRYSTAL_TEX_SIZE / 2;
const CRYSTAL_VARIANTS = 7;
const CRYSTAL_RENDER_TARGET_DIAMETER = ABILITIES.ICE.CRYSTAL_RADIUS * 2;
// Bounding boxes originales medidos en las texturas 72px; escala por variante
// para que el lado mayor quepa en diámetro 20 sin deformar las proporciones.
const CRYSTAL_RENDER_BASE_BOUNDS = [
    [26, 38], [20, 31], [25, 38], [24, 34], [23, 31], [24, 37], [24, 34]
] as const;
const CRYSTAL_RENDER_SCALES = CRYSTAL_RENDER_BASE_BOUNDS.map(([width, height]) =>
    Math.min(
        CRYSTAL_RENDER_TARGET_DIAMETER / width,
        CRYSTAL_RENDER_TARGET_DIAMETER / height
    )
);

/**
 * Renderizado optimizado de cristales de hielo estilo racimo / aguja pixel-art
 * usando texturas cacheadas en GPU, efecto de ruptura (shatter) con esquirlas
 * y bloque de congelación sobre la paleta del rival.
 */
export class WorldOfIceEffect {
    private crystalSprites: Phaser.GameObjects.Image[] = [];
    private shatterGraphics: Phaser.GameObjects.Graphics;
    private freezeGraphics: Phaser.GameObjects.Graphics;

    private activeShatters: ShatterInstance[] = [];
    private shatterDirty = false;
    private freezeDirty = false;

    constructor(scene: Phaser.Scene) {
        this.ensureCrystalTextures(scene);

        for (let i = 0; i < ABILITIES.ICE.CRYSTAL_COUNT; i++) {
            const img = scene.add.image(0, 0, `ice-crystal-v2-${i % CRYSTAL_VARIANTS}`);
            img.setDepth(3);
            img.setVisible(false);
            this.crystalSprites.push(img);
        }

        this.shatterGraphics = scene.add.graphics();
        this.freezeGraphics = scene.add.graphics();

        this.shatterGraphics.setDepth(4);
        this.freezeGraphics.setDepth(4);
    }

    /**
     * Pre-renderiza 7 variantes distintas de cristales de hielo una sola vez.
     */
    private ensureCrystalTextures(scene: Phaser.Scene): void {
        for (let variant = 0; variant < CRYSTAL_VARIANTS; variant++) {
            const key = `ice-crystal-v2-${variant}`;
            if (scene.textures.exists(key)) continue;

            const g = scene.make.graphics({}, false);
            this.drawCrystalVariant(g, CRYSTAL_TEX_CENTER, CRYSTAL_TEX_CENTER, variant);
            g.generateTexture(key, CRYSTAL_TEX_SIZE, CRYSTAL_TEX_SIZE);
            g.destroy();
        }
    }

    private drawCrystalVariant(
        g: Phaser.GameObjects.Graphics,
        cx: number,
        cy: number,
        variant: number
    ): void {
                // Tamaño reducido para ajustarse al diámetro de colisión (20px).
        const configs = [
            { scale: 0.58, tilt: 0.06, tipY: -35, tipX: 0, leftSpike: true, rightSpike: false, base: 'wide' },
            { scale: 0.52, tilt: -0.08, tipY: -32, tipX: -1, leftSpike: false, rightSpike: true, base: 'narrow' },
            { scale: 0.56, tilt: 0.02, tipY: -38, tipX: 0, leftSpike: true, rightSpike: false, base: 'wide' },
            { scale: 0.54, tilt: -0.05, tipY: -34, tipX: 1, leftSpike: false, rightSpike: true, base: 'mid' },
            { scale: 0.50, tilt: 0.10, tipY: -31, tipX: -2, leftSpike: true, rightSpike: true, base: 'split' },
            { scale: 0.57, tilt: -0.03, tipY: -36, tipX: 2, leftSpike: false, rightSpike: false, base: 'tall' },
            { scale: 0.53, tilt: 0.00, tipY: -33, tipX: 0, leftSpike: true, rightSpike: true, base: 'low' },
        ] as const;
        const cfg = configs[variant % configs.length];
        const cos = Math.cos(cfg.tilt);
        const sin = Math.sin(cfg.tilt);

        const pt = (lx: number, ly: number): [number, number] => {
            const slx = lx * cfg.scale;
            const sly = ly * cfg.scale;
            return [cx + (slx * cos - sly * sin), cy + (slx * sin + sly * cos)];
        };

        // Base inferior: distinta por variante.
        if (cfg.base !== 'narrow') {
            this.drawShard(g, pt(-16, 16), pt(-8, 10), pt(-12, 22), pt(-20, 20), 0x00337a, 0x008cd6, 0xa3f0ff);
        }
        if (cfg.base !== 'tall') {
            this.drawShard(g, pt(10, 16), pt(19, 18), pt(16, 23), pt(7, 21), 0x00337a, 0x008cd6, 0xa3f0ff);
        }
        this.drawShard(g, pt(-9, 10), pt(-4, -2), pt(0, 17), pt(-7, 19), 0x00337a, 0x42cbff, 0xa3f0ff);
        this.drawShard(g, pt(3, 14), pt(12, 1), pt(16, 16), pt(7, 19), 0x00337a, 0x008cd6, 0x42cbff);
        if (cfg.base === 'split' || cfg.base === 'low') {
            this.drawShard(g, pt(-2, 18), pt(4, 12), pt(7, 22), pt(0, 24), 0x00337a, 0x42cbff, 0xe0f7ff);
        }

        // Agujas laterales secundarias.
        if (cfg.leftSpike) {
            const p = [pt(-14, 12), pt(-14, -10), pt(-12, -22), pt(-7, -8), pt(-6, 14)] as const;
            g.lineStyle(1.8, 0x00337a, 1);
            g.fillStyle(0x008cd6, 1);
            g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.fillPath(); g.strokePath();
            g.fillStyle(0xa3f0ff, 1); g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]); g.lineTo(p[2][0], p[2][1]); g.closePath(); g.fillPath();
        }
        if (cfg.rightSpike) {
            const p = [pt(4, 14), pt(11, -12), pt(12, -24), pt(16, -10), pt(15, 16)] as const;
            g.lineStyle(1.8, 0x00337a, 1);
            g.fillStyle(0x008cd6, 1);
            g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.fillPath(); g.strokePath();
            g.fillStyle(0x42cbff, 1); g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.lineTo(p[1][0], p[1][1]); g.lineTo(p[2][0], p[2][1]); g.closePath(); g.fillPath();
        }

        // Aguja principal dominante.
        const tip = pt(cfg.tipX, cfg.tipY);
        const apexL = pt(-9 + (variant % 2), cfg.tipY + 16);
        const apexR = pt(9 - (variant % 3 === 0 ? 1 : 0), cfg.tipY + 18);
        const ridge = pt(cfg.tipX, cfg.tipY + 26);
        const midL = pt(-8, 17);
        const midR = pt(8, 17);
        const midCenter = pt(cfg.tipX, 19);

        g.lineStyle(2, 0x002c77, 1);
        g.beginPath(); g.moveTo(midL[0], midL[1]); g.lineTo(apexL[0], apexL[1]); g.lineTo(tip[0], tip[1]); g.lineTo(apexR[0], apexR[1]); g.lineTo(midR[0], midR[1]); g.closePath(); g.strokePath();

        g.fillStyle(0x008cd6, 0.98);
        g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(apexR[0], apexR[1]); g.lineTo(midR[0], midR[1]); g.lineTo(midCenter[0], midCenter[1]); g.lineTo(ridge[0], ridge[1]); g.closePath(); g.fillPath();

        g.fillStyle(0x42cbff, 0.98);
        g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(ridge[0], ridge[1]); g.lineTo(midCenter[0], midCenter[1]); g.lineTo(midL[0], midL[1]); g.lineTo(apexL[0], apexL[1]); g.closePath(); g.fillPath();

        g.fillStyle(0xa3f0ff, 1);
        g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(ridge[0], ridge[1]); g.lineTo(apexL[0], apexL[1]); g.closePath(); g.fillPath();

        g.lineStyle(1.4, 0xffffff, 0.92);
        g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(ridge[0], ridge[1]); g.lineTo(midCenter[0], midCenter[1]); g.strokePath();
        g.lineStyle(1.0, 0xffffff, 0.75);
        g.beginPath(); g.moveTo(apexL[0], apexL[1]); g.lineTo(ridge[0], ridge[1]); g.lineTo(apexR[0], apexR[1]); g.strokePath();

        g.fillStyle(0xffffff, 0.95);
        g.fillCircle(tip[0], tip[1], 1.4);

        const sparks = [pt(-13, -16), pt(12, -20), pt(-7, -28), pt(10, 4), pt(0, -24)];
        g.fillStyle(0xe0f7ff, 0.75);
        sparks.forEach((sp, sIdx) => {
            if ((sIdx + variant) % 3 !== 0) g.fillRect(sp[0], sp[1], 1.4, 1.4);
        });
    }

    /**
     * Posiciona los sprites cacheados de los cristales activos sin redibujar geometría.
     */
    public renderCrystals(
        crystals: { x: number; y: number; rotation: number; pulse: number }[],
        _delta: number
    ): void {
        for (let i = 0; i < this.crystalSprites.length; i++) {
            const sprite = this.crystalSprites[i];
            if (i < crystals.length) {
                const c = crystals[i];
                const pulse = Math.sin(c.pulse) * 0.5 + 0.5;
                const variant = i % CRYSTAL_RENDER_SCALES.length;
                sprite.setPosition(c.x, c.y);
                sprite.setScale(CRYSTAL_RENDER_SCALES[variant] * (0.98 + 0.04 * pulse));
                sprite.setVisible(true);
            } else if (sprite.visible) {
                sprite.setVisible(false);
            }
        }
    }

    private drawShard(
        g: Phaser.GameObjects.Graphics,
        p1: [number, number],
        p2: [number, number],
        p3: [number, number],
        p4: [number, number],
        strokeColor: number,
        fillColor: number,
        highlightColor: number
    ): void {
        g.lineStyle(1.5, strokeColor, 0.9);
        g.fillStyle(fillColor, 0.95);
        g.beginPath();
        g.moveTo(p1[0], p1[1]);
        g.lineTo(p2[0], p2[1]);
        g.lineTo(p3[0], p3[1]);
        g.lineTo(p4[0], p4[1]);
        g.closePath();
        g.fillPath();
        g.strokePath();

        g.fillStyle(highlightColor, 0.85);
        g.beginPath();
        g.moveTo(p1[0], p1[1]);
        g.lineTo(p2[0], p2[1]);
        g.lineTo(p4[0], p4[1]);
        g.closePath();
        g.fillPath();
    }

    public playShatter(x: number, y: number): void {
        const shardColors = [0xffffff, 0xa3f0ff, 0x42cbff, 0x008cd6];
        const shards: ShatterInstance['shards'] = [];
        const shardCount = 10;

        for (let i = 0; i < shardCount; i++) {
            const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            const speed = 70 + Math.random() * 140;
            shards.push({
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 20,
                rot: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 12,
                scale: 0.6 + Math.random() * 0.8,
                color: shardColors[Math.floor(Math.random() * shardColors.length)],
            });
        }

        this.activeShatters.push({
            x,
            y,
            time: 0,
            duration: 0.48,
            shards,
        });
        this.shatterDirty = true;
    }

    public updateShatter(delta: number): void {
        if (this.activeShatters.length === 0) {
            if (this.shatterDirty) {
                this.shatterGraphics.clear();
                this.shatterDirty = false;
            }
            return;
        }

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        const g = this.shatterGraphics;
        g.clear();
        this.shatterDirty = true;

        for (let idx = this.activeShatters.length - 1; idx >= 0; idx--) {
            const s = this.activeShatters[idx];
            s.time += dt;
            const progress = s.time / s.duration;

            if (progress >= 1) {
                this.activeShatters.splice(idx, 1);
                continue;
            }

            this.drawShatter(g, s, progress, dt);
        }
    }

    private drawShatter(
        g: Phaser.GameObjects.Graphics,
        s: ShatterInstance,
        progress: number,
        dt: number
    ): void {
        const alpha = 1 - progress;
        const radius = 18 + progress * 90;

        g.lineStyle(3, 0xa3f0ff, alpha * 0.85);
        g.strokeCircle(s.x, s.y, radius);

        g.lineStyle(1.5, 0xffffff, alpha);
        g.strokeCircle(s.x, s.y, radius * 0.6);

        for (const shard of s.shards) {
            shard.rot += shard.rotSpeed * dt;
            const sx = s.x + shard.vx * s.time;
            const sy = s.y + shard.vy * s.time + (s.time * s.time * 90);

            const cos = Math.cos(shard.rot);
            const sin = Math.sin(shard.rot);
            const sc = shard.scale * (1 - progress * 0.35);

            const p1x = sx - (-10 * sc) * sin;
            const p1y = sy + (-10 * sc) * cos;
            const p2x = sx + (5 * sc * cos - (6 * sc) * sin);
            const p2y = sy + (5 * sc * sin + (6 * sc) * cos);
            const p3x = sx + (-5 * sc * cos - (6 * sc) * sin);
            const p3y = sy + (-5 * sc * sin + (6 * sc) * cos);

            g.fillStyle(shard.color, alpha * 0.95);
            g.fillTriangle(p1x, p1y, p2x, p2y, p3x, p3y);
        }

        g.fillStyle(0xffffff, alpha);
        for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2 + progress * 4;
            const dist = radius * 0.85;
            g.fillCircle(s.x + Math.cos(angle) * dist, s.y + Math.sin(angle) * dist, 1.5);
        }
    }

    /**
     * Dibuja el bloque de hielo translúcido alrededor de la paleta congelada.
     */
    public renderFreezeBlock(paddleX: number, paddleY: number, _delta: number): void {
        this.freezeGraphics.clear();
        this.freezeDirty = true;

        const pulse = Math.sin(Date.now() * 0.006) * 0.5 + 0.5;
        const halfW = 26;
        const halfH = 66;

        this.freezeGraphics.fillStyle(0x88ffff, 0.22 + 0.12 * pulse);
        this.freezeGraphics.fillRect(paddleX - halfW, paddleY - halfH, halfW * 2, halfH * 2);

        this.freezeGraphics.lineStyle(2, 0xffffff, 0.55);
        this.freezeGraphics.beginPath();
        this.freezeGraphics.moveTo(paddleX - halfW + 6, paddleY - halfH + 8);
        this.freezeGraphics.lineTo(paddleX - 4, paddleY - 20);
        this.freezeGraphics.lineTo(paddleX + 2, paddleY - 32);
        this.freezeGraphics.strokePath();

        this.freezeGraphics.beginPath();
        this.freezeGraphics.moveTo(paddleX + halfW - 6, paddleY + halfH - 8);
        this.freezeGraphics.lineTo(paddleX + 4, paddleY + 20);
        this.freezeGraphics.lineTo(paddleX - 2, paddleY + 32);
        this.freezeGraphics.strokePath();

        this.freezeGraphics.lineStyle(3, 0x00ffff, 0.75 + 0.15 * pulse);
        this.freezeGraphics.strokeRect(paddleX - halfW, paddleY - halfH, halfW * 2, halfH * 2);
    }

    public clearFreezeBlock(): void {
        if (!this.freezeDirty) return;
        this.freezeGraphics.clear();
        this.freezeDirty = false;
    }

    public clear(): void {
        for (const sprite of this.crystalSprites) {
            sprite.setVisible(false);
        }
        if (this.shatterDirty) {
            this.shatterGraphics.clear();
            this.shatterDirty = false;
        }
        this.clearFreezeBlock();
        this.activeShatters = [];
    }

    public destroy(): void {
        this.clear();
        for (const sprite of this.crystalSprites) {
            sprite.destroy();
        }
        this.crystalSprites = [];
        this.shatterGraphics.destroy();
        this.freezeGraphics.destroy();
    }
}
