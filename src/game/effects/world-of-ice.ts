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

/**
 * Renderizado de cristales de hielo estilo racimo / aguja pixel-art (como la referencia visual),
 * efecto de ruptura (shatter) dinámico múltiple con esquirlas desintegrándose y bloque de congelación sobre la paleta del rival.
 */
export class WorldOfIceEffect {
    private graphics: Phaser.GameObjects.Graphics;
    private shatterGraphics: Phaser.GameObjects.Graphics;
    private freezeGraphics: Phaser.GameObjects.Graphics;

    private activeShatters: ShatterInstance[] = [];

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.shatterGraphics = scene.add.graphics();
        this.freezeGraphics = scene.add.graphics();

        this.graphics.setDepth(3);
        this.shatterGraphics.setDepth(4);
        this.freezeGraphics.setDepth(4);
    }

    /**
     * Dibuja los cristales de hielo activos con estilo racimo de agujas pixel-art
     * (con cabezas apuntando siempre hacia arriba, variedad entre cristales, tamaño balanceado
     * y sin el círculo/halo celeste alrededor).
     */
    public renderCrystals(
        crystals: { x: number; y: number; rotation: number; pulse: number }[],
        _delta: number
    ): void {
        this.graphics.clear();
        const g = this.graphics;

        crystals.forEach((c, index) => {
            const pulse = Math.sin(c.pulse) * 0.5 + 0.5;
            const cx = c.x;
            const cy = c.y;

            // Variantes estilizadas para que cada cristal sea variado en tamaño, inclinación sutil y agujas:
            // Variante 0: Clásico esbelto con 2 agujas laterales asimétricas
            // Variante 1: Cristal doble dominante con punta inclinada a la izquierda
            // Variante 2: Cristal afilado vertical con racimo basal amplio
            // Variante 3: Cristal estilizado con aguja acompañante alta a la derecha
            const variant = index % 4;

            // Escala general adecuada (aumentada ~15% respecto a la anterior pero manteniendo balance perfecto)
            const baseScale = [0.72, 0.65, 0.70, 0.68][variant];
            // Inclinación muy sutil para que apunten claramente hacia arriba (entre -6° y +6°)
            const tiltAngles = [0.06, -0.08, 0.02, -0.05];
            const tilt = tiltAngles[variant];

            const cos = Math.cos(tilt);
            const sin = Math.sin(tilt);

            // Helper de transformación 2D local a global con escala y centrado vertical
            const pt = (lx: number, ly: number): [number, number] => {
                const slx = lx * baseScale;
                const sly = ly * baseScale;
                return [
                    cx + (slx * cos - sly * sin),
                    cy + (slx * sin + sly * cos)
                ];
            };

            // Paleta Pixel Art de la referencia:
            // Borde oscuro profundo: #00337a
            // Sombra / faceta derecha: #008cd6
            // Cuerpo medio / azul cielo: #42cbff
            // Faceta frontal iluminada: #a3f0ff
            // Reflejo blanco brillante: #ffffff

            // --- A. Base de esquirlas inferiores ---
            if (variant !== 1) {
                this.drawShard(g, pt(-16, 16), pt(-8, 10), pt(-12, 22), pt(-20, 20), 0x00337a, 0x008cd6, 0xa3f0ff);
            }
            this.drawShard(g, pt(10, 16), pt(19, 18), pt(16, 23), pt(7, 21), 0x00337a, 0x008cd6, 0xa3f0ff);
            this.drawShard(g, pt(-9, 10), pt(-4, -2), pt(0, 17), pt(-7, 19), 0x00337a, 0x42cbff, 0xa3f0ff);
            this.drawShard(g, pt(3, 14), pt(12, 1), pt(16, 16), pt(7, 19), 0x00337a, 0x008cd6, 0x42cbff);

            // --- B. Agujas laterales secundarias (varían según variante) ---
            if (variant === 0 || variant === 2) {
                // Aguja secundaria izquierda
                const pL1 = pt(-14, 12);
                const pL2 = pt(-14, -10);
                const pL3 = pt(-12, -22); // Punta hacia arriba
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
                // Aguja secundaria derecha más alta
                const pR1 = pt(4, 14);
                const pR2 = pt(11, -12);
                const pR3 = pt(12, -24); // Punta hacia arriba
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

            // --- C. AGUJA PRINCIPAL DOMINANTE (Cabeza apuntando directamente hacia arriba) ---
            const tipY = variant === 2 ? -38 : (variant === 1 ? -33 : -35);
            const tipX = variant === 1 ? -1 : (variant === 3 ? 1 : 0);

            const tip = pt(tipX, tipY);                // Cabeza en el eje vertical
            const apexL = pt(-9, tipY + 16);          // Hombro izquierdo
            const apexR = pt(9, tipY + 18);           // Hombro derecho
            const ridge = pt(tipX, tipY + 26);         // Arista central
            const midL = pt(-8, 17);                  // Base izq
            const midR = pt(8, 17);                   // Base der
            const midCenter = pt(tipX, 19);           // Base centro

            // Silueta / contorno oscuro sin halo exterior
            g.lineStyle(2, 0x002c77, 1);
            g.beginPath();
            g.moveTo(midL[0], midL[1]);
            g.lineTo(apexL[0], apexL[1]);
            g.lineTo(tip[0], tip[1]);
            g.lineTo(apexR[0], apexR[1]);
            g.lineTo(midR[0], midR[1]);
            g.closePath();
            g.strokePath();

            // Faceta derecha en sombra (#008cd6)
            g.fillStyle(0x008cd6, 0.98);
            g.beginPath();
            g.moveTo(tip[0], tip[1]);
            g.lineTo(apexR[0], apexR[1]);
            g.lineTo(midR[0], midR[1]);
            g.lineTo(midCenter[0], midCenter[1]);
            g.lineTo(ridge[0], ridge[1]);
            g.closePath();
            g.fillPath();

            // Faceta frontal / cuerpo (#42cbff)
            g.fillStyle(0x42cbff, 0.98);
            g.beginPath();
            g.moveTo(tip[0], tip[1]);
            g.lineTo(ridge[0], ridge[1]);
            g.lineTo(midCenter[0], midCenter[1]);
            g.lineTo(midL[0], midL[1]);
            g.lineTo(apexL[0], apexL[1]);
            g.closePath();
            g.fillPath();

            // Faceta frontal superior iluminada (#a3f0ff)
            g.fillStyle(0xa3f0ff, 1);
            g.beginPath();
            g.moveTo(tip[0], tip[1]);
            g.lineTo(ridge[0], ridge[1]);
            g.lineTo(apexL[0], apexL[1]);
            g.closePath();
            g.fillPath();

            // Arista longitudinal blanca reflectante
            g.lineStyle(1.4, 0xffffff, 0.92);
            g.beginPath();
            g.moveTo(tip[0], tip[1]);
            g.lineTo(ridge[0], ridge[1]);
            g.lineTo(midCenter[0], midCenter[1]);
            g.strokePath();

            // Bisel horizontal
            g.lineStyle(1.0, 0xffffff, 0.75);
            g.beginPath();
            g.moveTo(apexL[0], apexL[1]);
            g.lineTo(ridge[0], ridge[1]);
            g.lineTo(apexR[0], apexR[1]);
            g.strokePath();

            // Destello en la punta de la cabeza
            g.fillStyle(0xffffff, 0.9 + 0.1 * pulse);
            g.fillCircle(tip[0], tip[1], 1.5);

            // Chispitas sutiles flotantes (pequeños puntos de escarcha pixel-art, sin halo)
            const sparks = [
                pt(-13, -16), pt(12, -20), pt(-7, -28), pt(10, 4)
            ];
            g.fillStyle(0xe0f7ff, 0.75);
            sparks.forEach((sp, sIdx) => {
                if ((sIdx + variant) % 2 === 0) {
                    g.fillRect(sp[0], sp[1], 1.5, 1.5);
                }
            });
        });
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

        // Faceta iluminada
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
                vy: Math.sin(angle) * speed - 20, // Impulso ligeramente ascendente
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
    }

    public updateShatter(delta: number): void {
        if (this.activeShatters.length === 0) {
            this.shatterGraphics.clear();
            return;
        }

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        const g = this.shatterGraphics;
        g.clear();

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

        // Onda expansiva de escarcha (shockwave)
        g.lineStyle(3, 0xa3f0ff, alpha * 0.85);
        g.strokeCircle(s.x, s.y, radius);

        g.lineStyle(1.5, 0xffffff, alpha);
        g.strokeCircle(s.x, s.y, radius * 0.6);

        // Renderizado y movimiento de las esquirlas poligonales rotando en el aire
        for (const shard of s.shards) {
            shard.rot += shard.rotSpeed * dt;
            const sx = s.x + shard.vx * (s.time);
            const sy = s.y + shard.vy * (s.time) + (s.time * s.time * 90); // Gravedad suave

            const cos = Math.cos(shard.rot);
            const sin = Math.sin(shard.rot);
            const sc = shard.scale * (1 - progress * 0.35);

            // Dibujar triángulo/esquirla afilada
            const p1 = [sx + (0 * cos - (-10 * sc) * sin), sy + (0 * sin + (-10 * sc) * cos)];
            const p2 = [sx + (5 * sc * cos - (6 * sc) * sin), sy + (5 * sc * sin + (6 * sc) * cos)];
            const p3 = [sx + (-5 * sc * cos - (6 * sc) * sin), sy + (-5 * sc * sin + (6 * sc) * cos)];

            g.fillStyle(shard.color, alpha * 0.95);
            g.beginPath();
            g.moveTo(p1[0], p1[1]);
            g.lineTo(p2[0], p2[1]);
            g.lineTo(p3[0], p3[1]);
            g.closePath();
            g.fillPath();

            // Borde brillante en la esquirla
            g.lineStyle(1, 0xffffff, alpha * 0.8);
            g.strokePath();
        }

        // Micro-destellos de escarcha
        g.fillStyle(0xffffff, alpha);
        for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2 + progress * 4;
            const dist = radius * 0.85;
            g.fillCircle(s.x + Math.cos(angle) * dist, s.y + Math.sin(angle) * dist, 1.5);
        }
    }

    /**
     * Dibuja el bloque de hielo translúcido alrededor de la paleta congelada.
     * Se dibuja en la posición actual de la paleta.
     */
    public renderFreezeBlock(paddleX: number, paddleY: number, _delta: number): void {
        this.freezeGraphics.clear();

        const pulse = Math.sin(Date.now() * 0.006) * 0.5 + 0.5;
        const halfW = 26;
        const halfH = 66;

        // Relleno de hielo
        this.freezeGraphics.fillStyle(0x88ffff, 0.22 + 0.12 * pulse);
        this.freezeGraphics.fillRect(paddleX - halfW, paddleY - halfH, halfW * 2, halfH * 2);

        // Grietas internas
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

        // Borde brillante
        this.freezeGraphics.lineStyle(3, 0x00ffff, 0.75 + 0.15 * pulse);
        this.freezeGraphics.strokeRect(paddleX - halfW, paddleY - halfH, halfW * 2, halfH * 2);
    }

    public clearFreezeBlock(): void {
        this.freezeGraphics.clear();
    }

    public clear(): void {
        this.graphics.clear();
        this.shatterGraphics.clear();
        this.freezeGraphics.clear();
        this.activeShatters = [];
    }

    public destroy(): void {
        this.clear();
        this.graphics.destroy();
        this.shatterGraphics.destroy();
        this.freezeGraphics.destroy();
    }
}
