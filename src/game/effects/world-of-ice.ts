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

const CRYSTAL_TEX_SIZE = 84;
const CRYSTAL_TEX_CENTER = CRYSTAL_TEX_SIZE / 2;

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
            const img = scene.add.image(0, 0, `ice-crystal-${i % 4}`);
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
     * Pre-renderiza las 4 variantes de cristales de hielo una sola vez en textura
     * para evitar triangular decenas de polígonos cada frame.
     */
    private ensureCrystalTextures(scene: Phaser.Scene): void {
        for (let variant = 0; variant < 4; variant++) {
            const key = `ice-crystal-${variant}`;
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
        // Escala general aumentada un 30% respecto a la anterior
        const baseScale = [0.936, 0.845, 0.910, 0.884][variant];
        const tiltAngles = [0.06, -0.08, 0.02, -0.05];
        const tilt = tiltAngles[variant];

        const cos = Math.cos(tilt);
        const sin = Math.sin(tilt);

        const pt = (lx: number, ly: number): [number, number] => {
            const slx = lx * baseScale;
            const sly = ly * baseScale;
            return [
                cx + (slx * cos - sly * sin),
                cy + (slx * sin + sly * cos)
            ];
        };

        // --- A. Base de esquirlas inferiores ---
        if (variant !== 1) {
            this.drawShard(g, pt(-16, 16), pt(-8, 10), pt(-12, 22), pt(-20, 20), 0x00337a, 0x008cd6, 0xa3f0ff);
        }
        this.drawShard(g, pt(10, 16), pt(19, 18), pt(16, 23), pt(7, 21), 0x00337a, 0x008cd6, 0xa3f0ff);
        this.drawShard(g, pt(-9, 10), pt(-4, -2), pt(0, 17), pt(-7, 19), 0x00337a, 0x42cbff, 0xa3f0ff);
        this.drawShard(g, pt(3, 14), pt(12, 1), pt(16, 16), pt(7, 19), 0x00337a, 0x008cd6, 0x42cbff);

        // --- B. Agujas laterales secundarias ---
        if (variant === 0 || variant === 2) {
            const pL1 = pt(-14, 12);
            const pL2 = pt(-14, -10);
            const pL3 = pt(-12, -22);
            const pL4 = pt(-7, -8);
            const pL5 = pt(-6, 14);

            g.lineStyle(1.8, 0x00337a, 1);
            g.fillStyle(0x008cd6, 1);
            g.beginPath();
            g.moveTo(pL1[0], pL1[1]);
            g.lineTo(pL2[0], pL2[1]);
            g.lineTo(pL3[0], pL3[1]);
            g.lineTo(pL4[0], pL4[1]);
            g.lineTo(pL5[0], pL5[1]);
            g.closePath();
            g.fillPath();
            g.strokePath();

            g.fillStyle(0xa3f0ff, 1);
            g.beginPath();
            g.moveTo(pL1[0], pL1[1]);
            g.lineTo(pL2[0], pL2[1]);
            g.lineTo(pL3[0], pL3[1]);
            g.closePath();
            g.fillPath();
        }

        if (variant === 1 || variant === 3) {
            const pR1 = pt(4, 14);
            const pR2 = pt(11, -12);
            const pR3 = pt(12, -24);
            const pR4 = pt(16, -10);
            const pR5 = pt(15, 16);

            g.lineStyle(1.8, 0x00337a, 1);
            g.fillStyle(0x008cd6, 1);
            g.beginPath();
            g.moveTo(pR1[0], pR1[1]);
            g.lineTo(pR2[0], pR2[1]);
            g.lineTo(pR3[0], pR3[1]);
            g.lineTo(pR4[0], pR4[1]);
            g.lineTo(pR5[0], pR5[1]);
            g.closePath();
            g.fillPath();
            g.strokePath();

            g.fillStyle(0x42cbff, 1);
            g.beginPath();
            g.moveTo(pR1[0], pR1[1]);
            g.lineTo(pR2[0], pR2[1]);
            g.lineTo(pR3[0], pR3[1]);
            g.closePath();
            g.fillPath();
        }

        // --- C. Aguja principal dominante ---
        const tipY = variant === 2 ? -38 : (variant === 1 ? -33 : -35);
        const tipX = variant === 1 ? -1 : (variant === 3 ? 1 : 0);

        const tip = pt(tipX, tipY);
        const apexL = pt(-9, tipY + 16);
        const apexR = pt(9, tipY + 18);
        const ridge = pt(tipX, tipY + 26);
        const midL = pt(-8, 17);
        const midR = pt(8, 17);
        const midCenter = pt(tipX, 19);

        g.lineStyle(2, 0x002c77, 1);
        g.beginPath();
        g.moveTo(midL[0], midL[1]);
        g.lineTo(apexL[0], apexL[1]);
        g.lineTo(tip[0], tip[1]);
        g.lineTo(apexR[0], apexR[1]);
        g.lineTo(midR[0], midR[1]);
        g.closePath();
        g.strokePath();

        g.fillStyle(0x008cd6, 0.98);
        g.beginPath();
        g.moveTo(tip[0], tip[1]);
        g.lineTo(apexR[0], apexR[1]);
        g.lineTo(midR[0], midR[1]);
        g.lineTo(midCenter[0], midCenter[1]);
        g.lineTo(ridge[0], ridge[1]);
        g.closePath();
        g.fillPath();

        g.fillStyle(0x42cbff, 0.98);
        g.beginPath();
        g.moveTo(tip[0], tip[1]);
        g.lineTo(ridge[0], ridge[1]);
        g.lineTo(midCenter[0], midCenter[1]);
        g.lineTo(midL[0], midL[1]);
        g.lineTo(apexL[0], apexL[1]);
        g.closePath();
        g.fillPath();

        g.fillStyle(0xa3f0ff, 1);
        g.beginPath();
        g.moveTo(tip[0], tip[1]);
        g.lineTo(ridge[0], ridge[1]);
        g.lineTo(apexL[0], apexL[1]);
        g.closePath();
        g.fillPath();

        g.lineStyle(1.4, 0xffffff, 0.92);
        g.beginPath();
        g.moveTo(tip[0], tip[1]);
        g.lineTo(ridge[0], ridge[1]);
        g.lineTo(midCenter[0], midCenter[1]);
        g.strokePath();

        g.lineStyle(1.0, 0xffffff, 0.75);
        g.beginPath();
        g.moveTo(apexL[0], apexL[1]);
        g.lineTo(ridge[0], ridge[1]);
        g.lineTo(apexR[0], apexR[1]);
        g.strokePath();

        g.fillStyle(0xffffff, 0.95);
        g.fillCircle(tip[0], tip[1], 1.5);

        const sparks = [pt(-13, -16), pt(12, -20), pt(-7, -28), pt(10, 4)];
        g.fillStyle(0xe0f7ff, 0.75);
        sparks.forEach((sp, sIdx) => {
            if ((sIdx + variant) % 2 === 0) {
                g.fillRect(sp[0], sp[1], 1.5, 1.5);
            }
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
                sprite.setPosition(c.x, c.y);
                sprite.setScale(0.98 + 0.04 * pulse);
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
