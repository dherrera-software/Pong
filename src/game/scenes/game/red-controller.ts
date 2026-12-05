import type { GameScene } from './scene-api';

/** Controlador visual de habilidades rojas. */
export class RedController {
    constructor(private readonly scene: GameScene) {}

    /** Aplica/elimina el tinte rojo sangre en la paleta afectada por Bloodshot. */
    public updateBloodshotVisual(): void {
        const s = this.scene;
        const tempStacks = s.redAbilities.getBloodshotStacks();
        const tempTarget = s.redAbilities.getBloodshotTarget();
        const permStacks = s.redAbilities.getBloodshotPermStacks();
        const permTarget = s.redAbilities.getBloodshotPermTarget();
        const p1 = s.leftPaddle;
        const p2 = s.rightPaddle;

        p1.clearTint();
        p2.clearTint();
        if (!s.redAbilities.isEnabled()) return;

        const target = tempTarget ?? permTarget;
        const stacks = tempTarget !== null ? tempStacks : permStacks;
        if (target === null || stacks <= 0) return;

        const colors = [0xffffff, 0xffb3b3, 0xff3b3b, 0x8b0000];
        const tint = colors[Math.max(0, Math.min(3, stacks))];
        const paddle = target === 1 ? p1 : p2;
        paddle.setTint(tint);
    }

    public clearBloodshotVisual(): void {
        this.scene.leftPaddle.clearTint();
        this.scene.rightPaddle.clearTint();
    }

    /** Animación Phantom Ball: desintegración/regeneración molecular simple. */
    public playPhantomEffect(x: number, y: number, color: number): void {
        const s = this.scene as any;
        const rnd = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
        for (let i = 0; i < 18; i++) {
            const px = x + rnd(-10, 10);
            const py = y + rnd(-14, 14);
            const p = s.add.rectangle(px, py, rnd(2, 4), rnd(2, 4), color, 0.9);
            p.setDepth(40);
            s.tweens.add({
                targets: p,
                x: px + rnd(-26, 26),
                y: py + rnd(-26, 26),
                alpha: 0,
                scale: 0.2,
                duration: rnd(220, 520),
                ease: 'Quad.Out',
                onComplete: () => p.destroy()
            });
        }
    }
}
