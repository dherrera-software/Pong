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
    readonly p1CursorArrow: Phaser.GameObjects.Text;
    readonly p2CursorArrow: Phaser.GameObjects.Text;
    readonly simultaneousBottomPrompt: Phaser.GameObjects.Text;

    constructor(
        scene: Phaser.Scene,
        container: Phaser.GameObjects.Container,
        callbacks: PaddleSelectViewCallbacks
    ) {
        const title = scene.add.text(GAME_WIDTH / 2, 205, 'CHOOSE YOUR PADDLES', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);
        container.add(title);

        const subtitle = scene.add.text(GAME_WIDTH / 2, 226, 'BOTH PLAYERS MUST CHOOSE DIFFERENT STYLES', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(subtitle);

        // --- COLUMNA JUGADOR 1 (Izquierda) ---
        const p1Title = scene.add.text(230, 252, 'PLAYER 1 (W/S)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#00ffff',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(p1Title);

        this.p1ReadyText = scene.add.text(230, 272, 'READY: D / SPACE', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p1ReadyText);

        // Cursor P1
        this.p1CursorArrow = scene.add.text(145, 305, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#00ffff'
        }).setOrigin(0.5).setDepth(11);
        container.add(this.p1CursorArrow);

        // Opciones P1
        const skinNames = PADDLE_SKINS.map((skin) => PADDLE_SKIN_LABELS[skin]);
        const startY = 305;
        const spacingY = 36;

        skinNames.forEach((name, i) => {
            const opt = scene.add.text(230, startY + i * spacingY, name, {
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

        // --- COLUMNA JUGADOR 2 (Derecha) ---
        const p2Title = scene.add.text(570, 252, 'PLAYER 2 (\u2191/\u2193)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#ff0055',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(p2Title);

        this.p2ReadyText = scene.add.text(570, 272, 'READY: ENTER', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p2ReadyText);

        // Cursor P2
        this.p2CursorArrow = scene.add.text(485, 305, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#ff0055'
        }).setOrigin(0.5).setDepth(11);
        container.add(this.p2CursorArrow);

        skinNames.forEach((name, i) => {
            const opt = scene.add.text(570, startY + i * spacingY, name, {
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
        this.simultaneousBottomPrompt = scene.add.text(GAME_WIDTH / 2, 460, 'PRESS ESC TO GO BACK', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#666666',
            letterSpacing: 2
        }).setOrigin(0.5);
        container.add(this.simultaneousBottomPrompt);
    }
}
