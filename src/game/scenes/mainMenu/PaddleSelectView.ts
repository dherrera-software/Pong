/** Vista de la pantalla de selección simultánea de paletas (P1 / P2). */
import { GAME_WIDTH, RETRO_FONT } from '../../config/gameplay';
import { isTouchDevice } from '../../ui/touch-controls';
import { PADDLE_SKIN_LABELS, PADDLE_SKINS } from './menuState';

export interface PaddleSelectViewCallbacks {
    onP1OptionClick(index: number): void;
    onP2OptionClick(index: number): void;
}

export class PaddleSelectView {
    readonly p1ReadyText: Phaser.GameObjects.Text;
    readonly p2ReadyText: Phaser.GameObjects.Text;
    readonly p1OptionTexts: Phaser.GameObjects.Text[] = [];
    readonly p2OptionTexts: Phaser.GameObjects.Text[] = [];
    readonly p1OptionHighlights: Phaser.GameObjects.Rectangle[] = [];
    readonly p2OptionHighlights: Phaser.GameObjects.Rectangle[] = [];
    readonly p1CursorArrow: Phaser.GameObjects.Text;
    readonly p2CursorArrow: Phaser.GameObjects.Text;
    readonly simultaneousBottomPrompt: Phaser.GameObjects.Text;

    constructor(
        scene: Phaser.Scene,
        container: Phaser.GameObjects.Container,
        callbacks: PaddleSelectViewCallbacks
    ) {
        // --- Panel de cristal que agrupa toda la selección ---
        const panel = scene.add.graphics();
        panel.fillStyle(0x060a0e, 0.55);
        panel.fillRoundedRect(100, 186, 600, 306, 18);
        panel.lineStyle(2, 0x2f4650, 0.9);
        panel.strokeRoundedRect(100, 186, 600, 306, 18);
        panel.lineStyle(1, 0xffffff, 0.04);
        panel.strokeRoundedRect(106, 192, 588, 294, 14);

        // Red central sutil (guiño al campo de Pong).
        panel.lineStyle(2, 0x2f4650, 0.6);
        for (let y = 210; y < 470; y += 16) {
            panel.lineBetween(GAME_WIDTH / 2, y, GAME_WIDTH / 2, y + 8);
        }

        // Acentos neón en las esquinas del panel.
        panel.lineStyle(2, 0xc8ff00, 0.35);
        panel.lineBetween(112, 198, 134, 198);
        panel.lineBetween(112, 198, 112, 220);
        panel.lineBetween(688, 198, 666, 198);
        panel.lineBetween(688, 198, 688, 220);
        panel.lineBetween(112, 480, 134, 480);
        panel.lineBetween(112, 480, 112, 458);
        panel.lineBetween(688, 480, 666, 480);
        panel.lineBetween(688, 480, 688, 458);

        container.add(panel);

        const title = scene.add.text(GAME_WIDTH / 2, 214, 'CHOOSE YOUR PADDLES', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);
        container.add(title);

        const subtitle = scene.add.text(GAME_WIDTH / 2, 236, 'BOTH PLAYERS MUST CHOOSE DIFFERENT STYLES', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(subtitle);

        // --- COLUMNA JUGADOR 1 (Izquierda) ---
        const p1X = 250;
        const p2X = 550;
        const p1Color = 0x00ffff;
        const p2Color = 0xff0055;

        const p1Title = scene.add.text(p1X, 268, 'PLAYER 1 (W/S)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#00ffff',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(p1Title);

        this.p1ReadyText = scene.add.text(p1X, 288, 'READY: D / SPACE', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p1ReadyText);

        // Cursor P1
        this.p1CursorArrow = scene.add.text(145, 318, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#00ffff'
        }).setOrigin(0.5).setDepth(11);
        container.add(this.p1CursorArrow);

        // --- COLUMNA JUGADOR 2 (Derecha) ---
        const p2Title = scene.add.text(p2X, 268, 'PLAYER 2 (\u2191/\u2193)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#ff0055',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(p2Title);

        this.p2ReadyText = scene.add.text(p2X, 288, 'READY: ENTER', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p2ReadyText);

        // Cursor P2
        this.p2CursorArrow = scene.add.text(445, 318, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#ff0055'
        }).setOrigin(0.5).setDepth(11);
        container.add(this.p2CursorArrow);

        // Opciones P1 / P2
        const skinNames = PADDLE_SKINS.map((skin) => PADDLE_SKIN_LABELS[skin]);
        const startY = 318;
        const spacingY = 36;

        skinNames.forEach((name, i) => {
            const y = startY + i * spacingY;

            const highlight = scene.add.rectangle(p1X, y, 190, 28, p1Color, 0).setOrigin(0.5);
            highlight.setStrokeStyle(1, p1Color, 0);
            this.p1OptionHighlights.push(highlight);
            container.add(highlight);

            const opt = scene.add.text(p1X, y, name, {
                fontFamily: RETRO_FONT,
                fontSize: 14,
                color: '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                opt.setInteractive({ useHandCursor: true });
                opt.on('pointerdown', () => callbacks.onP1OptionClick(i));
            }

            this.p1OptionTexts.push(opt);
            container.add(opt);
        });

        skinNames.forEach((name, i) => {
            const y = startY + i * spacingY;

            const highlight = scene.add.rectangle(p2X, y, 190, 28, p2Color, 0).setOrigin(0.5);
            highlight.setStrokeStyle(1, p2Color, 0);
            this.p2OptionHighlights.push(highlight);
            container.add(highlight);

            const opt = scene.add.text(p2X, y, name, {
                fontFamily: RETRO_FONT,
                fontSize: 14,
                color: '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                opt.setInteractive({ useHandCursor: true });
                opt.on('pointerdown', () => callbacks.onP2OptionClick(i));
            }

            this.p2OptionTexts.push(opt);
            container.add(opt);
        });

        // Prompt inferior
        this.simultaneousBottomPrompt = scene.add.text(GAME_WIDTH / 2, 520, 'PRESS ESC TO GO BACK', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#666666',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(this.simultaneousBottomPrompt);
    }
}
