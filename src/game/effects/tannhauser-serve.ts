import { ABILITIES } from '../config/abilities';

/**
 * Efecto visual del saque Tannhäuser: carril de hielo recto tras la bola
 * y destello inicial al servir.
 */
export class TannhauserServeEffect {
    private graphics: Phaser.GameObjects.Graphics;
    private flashGraphics: Phaser.GameObjects.Graphics;

    private active = false;
    private flashActive = false;
    private flashTime = 0;
    private flashDuration = 0.3;

    private railX = 0;
    private railY = 0;
    private railAngle = 0;

    constructor(scene: Phaser.Scene) {
        this.graphics = scene.add.graphics();
        this.flashGraphics = scene.add.graphics();

        this.graphics.setDepth(5);
        this.flashGraphics.setDepth(6);
    }

    public beginServe(x: number, y: number, angle: number): void {
        this.active = true;
        this.railX = x;
        this.railY = y;
        this.railAngle = angle;

        this.flashActive = true;
        this.flashTime = 0;
    }

    public update(delta: number): void {
        if (!this.flashActive) return;

        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        this.flashTime += dt;

        if (this.flashTime >= this.flashDuration) {
            this.flashActive = false;
            this.flashGraphics.clear();
        } else {
            this.drawFlash();
        }
    }

    private drawFlash(): void {
        const g = this.flashGraphics;
        g.clear();

        const progress = this.flashTime / this.flashDuration;
        const alpha = 1 - progress;
        const radius = 36 + progress * 90;

        g.fillStyle(0x00ffff, alpha * 0.55);
        g.fillCircle(this.railX, this.railY, radius);
        g.fillStyle(0xffffff, alpha);
        g.fillCircle(this.railX, this.railY, radius * 0.4);
    }

    /**
     * Dibuja el carril de hielo recto desde la posición de la bola.
     * Se llama cada frame mientras el saque está activo.
     */
    public renderRail(x: number, y: number): void {
        if (!this.active) return;

        this.graphics.clear();
        const { RAIL_COLOR } = ABILITIES.TANNHAUSER;
        const length = 220;
        const steps = 24;

        // Resplandor del carril
        this.graphics.lineStyle(10, RAIL_COLOR, 0.18);
        this.graphics.beginPath();
        this.graphics.moveTo(x, y);
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = x + Math.cos(this.railAngle) * length * t;
            const py = y + Math.sin(this.railAngle) * length * t;
            this.graphics.lineTo(px, py);
        }
        this.graphics.strokePath();

        // Carril principal
        this.graphics.lineStyle(3, RAIL_COLOR, 0.7);
        this.graphics.beginPath();
        this.graphics.moveTo(x, y);
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = x + Math.cos(this.railAngle) * length * t;
            const py = y + Math.sin(this.railAngle) * length * t;
            this.graphics.lineTo(px, py);
        }
        this.graphics.strokePath();

        // Partículas deslizándose por el carril
        this.graphics.fillStyle(0xffffff, 0.85);
        const now = Date.now() * 0.003;
        for (let i = 0; i < 6; i++) {
            const t = (now + i * 0.18) % 1;
            const px = x + Math.cos(this.railAngle) * length * t;
            const py = y + Math.sin(this.railAngle) * length * t;
            this.graphics.fillCircle(px, py, 3);
        }
    }

    public endServe(): void {
        this.active = false;
        this.graphics.clear();
    }

    public clear(): void {
        this.graphics.clear();
        this.flashGraphics.clear();
        this.active = false;
        this.flashActive = false;
    }

    public destroy(): void {
        this.clear();
        this.graphics.destroy();
        this.flashGraphics.destroy();
    }
}
