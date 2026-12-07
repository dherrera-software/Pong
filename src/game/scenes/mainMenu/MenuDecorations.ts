/** Fondo CRT, paletas/pelota decorativas y parpadeo del menú principal. */
import { Math as PhaserMath } from 'phaser';
import { BALL_RADIUS, GAME_HEIGHT, GAME_WIDTH } from '../../config/gameplay';
import { createGameTextures } from '../../ui/neon';
import { PaddleKiAura } from '../../effects/paddle-aura';
import { BallTrail } from '../../effects/ball-trail';
import { SpinServeEffect } from '../../effects/spin-serve';
import type { PaddleSkin } from '../../types';
import type { MenuState, MenuStateStore } from './menuState';

export class MenuDecorations {
    private decoPaddleLeft!: Phaser.GameObjects.Image;
    private decoPaddleRight!: Phaser.GameObjects.Image;
    private decoAuraLeft?: PaddleKiAura;
    private decoAuraRight?: PaddleKiAura;
    private decoBall!: Phaser.GameObjects.Image;
    private decoBallTrail?: BallTrail;
    private decoBallSpin?: SpinServeEffect;
    private blinkText?: Phaser.GameObjects.Text;
    private actorsVisible = true;

    constructor(private scene: Phaser.Scene, private store: MenuStateStore) {}

    drawBackground(): void {
        const g = this.scene.add.graphics();

        g.fillStyle(0x0a0a0a, 1);
        g.fillRoundedRect(10, 10, GAME_WIDTH - 20, GAME_HEIGHT - 20, 30);

        g.lineStyle(2, 0x333333, 0.5);
        g.strokeRoundedRect(10, 10, GAME_WIDTH - 20, GAME_HEIGHT - 20, 30);

        g.fillStyle(0x000000, 1);
        g.fillRect(0, 0, GAME_WIDTH, 10);
        g.fillRect(0, GAME_HEIGHT - 10, GAME_WIDTH, 10);
        g.fillRect(0, 0, 10, GAME_HEIGHT);
        g.fillRect(GAME_WIDTH - 10, 0, 10, GAME_HEIGHT);
    }

    drawScanlines(): void {
        const overlay = this.scene.add.graphics();
        overlay.setDepth(100);
        overlay.setAlpha(0.06);

        for (let y = 0; y < GAME_HEIGHT; y += 3) {
            overlay.fillStyle(0x000000, 1);
            overlay.fillRect(0, y, GAME_WIDTH, 1);
        }
    }

    createActors(): void {
        // --- Decorative paddles (mismo diseño y aura que in-game) ---
        createGameTextures(this.scene);
        this.decoPaddleLeft = this.scene.add.image(50, GAME_HEIGHT / 2, 'neon-paddle-p1').setDepth(4);
        this.decoPaddleRight = this.scene.add.image(GAME_WIDTH - 50, GAME_HEIGHT / 2, 'neon-paddle-p2').setDepth(4);
        this.decoAuraLeft = new PaddleKiAura(this.scene, 'white');
        this.decoAuraRight = new PaddleKiAura(this.scene, 'white');

        // --- Decorative ball with trail (exact in-game texture) ---
        this.decoBallTrail = new BallTrail(this.scene, 5, 1);
        this.decoBallSpin = new SpinServeEffect(this.scene);

        this.decoBall = this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'neon-ball');
        this.decoBall.setDepth(3);
        this.store.decoBallVx = 220;
        this.store.decoBallVy = 160;
    }

    setBlinkText(text: Phaser.GameObjects.Text): void {
        this.blinkText = text;
    }

    setAuraSkins(p1Skin: PaddleSkin, p2Skin: PaddleSkin): void {
        this.decoAuraLeft?.setSkin(p1Skin);
        this.decoAuraRight?.setSkin(p2Skin);
    }

    setActorsVisible(visible: boolean): void {
        this.actorsVisible = visible;
        this.decoPaddleLeft?.setVisible(visible);
        this.decoPaddleRight?.setVisible(visible);
        this.decoBall?.setVisible(visible);
        if (!visible) {
            this.decoAuraLeft?.clear();
            this.decoAuraRight?.clear();
            this.decoBallSpin?.clear();
            this.decoBallTrail?.update(this.decoBall?.x ?? 0, this.decoBall?.y ?? 0, false);
        }
    }

    destroyAuras(): void {
        this.decoAuraLeft?.destroy();
        this.decoAuraRight?.destroy();
    }

    destroyTrail(): void {
        this.decoBallTrail?.destroy();
        this.decoBallSpin?.destroy();
    }

    update(delta: number, menuState: MenuState): void {
        this.animateDecoBall(delta);
        if (this.actorsVisible) {
            this.decoBallSpin?.update(this.decoBall.x, this.decoBall.y, delta, true);
            this.decoAuraLeft?.update(this.decoPaddleLeft, true, false, delta);
            this.decoAuraRight?.update(this.decoPaddleRight, true, false, delta);
        }

        if (menuState !== 'main') {
            return;
        }

        this.store.blinkTimer += delta;
        if (this.store.blinkTimer > 600) {
            this.store.blinkTimer = 0;
            this.blinkText!.setVisible(!this.blinkText!.visible);
        }
    }

    private animateDecoBall(delta: number): void {
        const dt = Math.min(delta / 1000, 0.05); // Límite de seguridad contra saltos por cambio de pestaña
        const R = BALL_RADIUS; // 10

        // Paletas decorativas: x = 50 (izq) y x = 750 (der). Ancho = 14.
        // Caras frontales exactas: 50 + 7 = 57 (izq) y 750 - 7 = 743 (der).
        const minX = 57 + R; // 67 (contacto exacto en la cara frontal de la paleta izquierda)
        const maxX = (GAME_WIDTH - 50 - 7) - R; // 733 (contacto exacto en la cara frontal de la paleta derecha)
        const minY = R + 20; // 30
        const maxY = GAME_HEIGHT - R - 20; // 570

        // Movimiento suave de la pelota con delta time
        this.decoBall.x += this.store.decoBallVx * dt;
        this.decoBall.y += this.store.decoBallVy * dt;

        // Rebotes limpios en paletas
        if (this.decoBall.x >= maxX) {
            this.decoBall.x = maxX;
            this.store.decoBallVx = -Math.abs(this.store.decoBallVx);
        } else if (this.decoBall.x <= minX) {
            this.decoBall.x = minX;
            this.store.decoBallVx = Math.abs(this.store.decoBallVx);
        }

        // Rebotes en bordes superior e inferior
        if (this.decoBall.y >= maxY) {
            this.decoBall.y = maxY;
            this.store.decoBallVy = -Math.abs(this.store.decoBallVy);
        } else if (this.decoBall.y <= minY) {
            this.decoBall.y = minY;
            this.store.decoBallVy = Math.abs(this.store.decoBallVy);
        }

        // Las paletas decorativas siguen suavemente a la pelota para interceptarla
        const paddleMinY = 110 / 2 + 20; // 75
        const paddleMaxY = GAME_HEIGHT - 110 / 2 - 20; // 525
        const targetY = PhaserMath.Clamp(this.decoBall.y, paddleMinY, paddleMaxY);

        if (this.store.decoBallVx > 0) {
            // Pelota hacia la derecha -> paleta derecha busca interceptar
            this.decoPaddleRight.y = PhaserMath.Linear(this.decoPaddleRight.y, targetY, 0.12);
            // Paleta izquierda regresa suavemente al centro
            this.decoPaddleLeft.y = PhaserMath.Linear(this.decoPaddleLeft.y, GAME_HEIGHT / 2, 0.02);
        } else {
            // Pelota hacia la izquierda -> paleta izquierda busca interceptar
            this.decoPaddleLeft.y = PhaserMath.Linear(this.decoPaddleLeft.y, targetY, 0.12);
            // Paleta derecha regresa suavemente al centro
            this.decoPaddleRight.y = PhaserMath.Linear(this.decoPaddleRight.y, GAME_HEIGHT / 2, 0.02);
        }
        // Rastro histórico fluido (las posiciones pasadas se propagan naturalmente)
        this.decoBallTrail!.update(this.decoBall.x, this.decoBall.y, this.actorsVisible);
    }
}
