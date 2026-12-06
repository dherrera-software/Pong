/** Vista de selección de paletas estilo roster (14 slots, estilo juego de pelea). */
import { GAME_WIDTH, RETRO_FONT } from '../../config/gameplay';
import { isTouchDevice } from '../../ui/touch-controls';
import { PADDLE_SKIN_LABELS, PADDLE_SKINS } from './menuState';

export interface PaddleSelectViewCallbacks {
    onP1OptionClick(index: number): void;
    onP2OptionClick(index: number): void;
}

export const ROSTER_SLOT_COUNT = 14;
const COLS = 7;
const SLOT_W = 58;
const SLOT_H = 58;
const GAP_X = 8;
const GAP_Y = 10;

const SKIN_COLORS: Record<string, number> = {
    white: 0xe6eef8,
    green: 0x39d98a,
    cyan: 0x35d7ff,
    yellow: 0xffd84a,
    pink: 0xff6fb1,
    purple: 0xa78bfa,
    orange: 0xff8a3d,
    red: 0xff4d5a,
    gray: 0x9aa3ad,
    black: 0x3a3a42,
    blue: 0x4d7cff,
    gold: 0xffc857,
    brown: 0x8b5a2b,
    dark_green: 0x1f7a4a
};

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
        const panel = scene.add.graphics();
        panel.fillStyle(0x060a0e, 0.58);
        panel.fillRoundedRect(70, 170, 660, 360, 18);
        panel.lineStyle(2, 0x2f4650, 0.9);
        panel.strokeRoundedRect(70, 170, 660, 360, 18);
        panel.lineStyle(1, 0xffffff, 0.04);
        panel.strokeRoundedRect(76, 176, 648, 348, 14);
        panel.lineStyle(2, 0xc8ff00, 0.28);
        panel.lineBetween(82, 182, 104, 182); panel.lineBetween(82, 182, 82, 204);
        panel.lineBetween(718, 182, 696, 182); panel.lineBetween(718, 182, 718, 204);
        panel.lineBetween(82, 518, 104, 518); panel.lineBetween(82, 518, 82, 496);
        panel.lineBetween(718, 518, 696, 518); panel.lineBetween(718, 518, 718, 496);
        container.add(panel);

        const title = scene.add.text(GAME_WIDTH / 2, 198, 'CHOOSE YOUR PADDLE', {
            fontFamily: RETRO_FONT, fontSize: 14, color: '#c8ff00', letterSpacing: 3
        }).setOrigin(0.5);
        container.add(title);
        container.add(scene.add.text(GAME_WIDTH / 2, 220, 'FIGHTER SELECT  ·  14 SLOTS', {
            fontFamily: RETRO_FONT, fontSize: 8, color: '#888888', letterSpacing: 2
        }).setOrigin(0.5));

        const p1X = 210;
        const p2X = 590;
        container.add(scene.add.text(p1X, 248, 'P1 (W/S)', {
            fontFamily: RETRO_FONT, fontSize: 11, color: '#00ffff', letterSpacing: 2
        }).setOrigin(0.5));
        this.p1ReadyText = scene.add.text(p1X, 266, 'READY: D / SPACE', {
            fontFamily: RETRO_FONT, fontSize: 7, color: '#888888', letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p1ReadyText);

        container.add(scene.add.text(p2X, 248, 'P2 (↑/↓)', {
            fontFamily: RETRO_FONT, fontSize: 11, color: '#ff0055', letterSpacing: 2
        }).setOrigin(0.5));
        this.p2ReadyText = scene.add.text(p2X, 266, 'READY: ENTER', {
            fontFamily: RETRO_FONT, fontSize: 7, color: '#888888', letterSpacing: 1
        }).setOrigin(0.5);
        container.add(this.p2ReadyText);

        this.p1CursorArrow = scene.add.text(0, 0, 'P1', {
            fontFamily: RETRO_FONT, fontSize: 7, color: '#00ffff'
        }).setOrigin(0.5).setDepth(12);
        container.add(this.p1CursorArrow);
        this.p2CursorArrow = scene.add.text(0, 0, 'P2', {
            fontFamily: RETRO_FONT, fontSize: 7, color: '#ff0055'
        }).setOrigin(0.5).setDepth(12);
        container.add(this.p2CursorArrow);

        const gridW = COLS * SLOT_W + (COLS - 1) * GAP_X;
        const startX = (GAME_WIDTH - gridW) / 2 + SLOT_W / 2;
        const startY = 332;

        for (let i = 0; i < ROSTER_SLOT_COUNT; i++) {
            const row = Math.floor(i / COLS);
            const col = i % COLS;
            const x = startX + col * (SLOT_W + GAP_X);
            const y = startY + row * (SLOT_H + GAP_Y);
            const skin = PADDLE_SKINS[i];
            const locked = !skin;
            const color = skin ? (SKIN_COLORS[skin] ?? 0xffffff) : 0x3a3a3a;
            const label = skin ? PADDLE_SKIN_LABELS[skin] : '???';

            const slot = scene.add.rectangle(x, y, SLOT_W, SLOT_H, locked ? 0x14181c : 0x101418, 1).setOrigin(0.5);
            slot.setStrokeStyle(2, locked ? 0x333333 : color, locked ? 0.35 : 0.45);
            container.add(slot);

            // inner paddle preview
            const preview = scene.add.rectangle(x, y - 6, 10, 30, color, locked ? 0.18 : 0.9).setOrigin(0.5);
            container.add(preview);

            const nameP1 = scene.add.text(x, y + 20, locked ? '?' : label.slice(0, 4), {
                fontFamily: RETRO_FONT, fontSize: 6, color: locked ? '#555555' : '#dddddd'
            }).setOrigin(0.5);
            container.add(nameP1);
            const nameP2 = scene.add.text(x, y + 20, '', {
                fontFamily: RETRO_FONT, fontSize: 6, color: '#000000'
            }).setOrigin(0.5).setVisible(false);
            container.add(nameP2);

            // Compatibility arrays for controller (indexed by roster slot)
            this.p1OptionTexts.push(nameP1);
            this.p2OptionTexts.push(nameP2);
            const p1Hl = scene.add.rectangle(x, y, SLOT_W + 4, SLOT_H + 4, 0x00ffff, 0).setOrigin(0.5);
            p1Hl.setStrokeStyle(2, 0x00ffff, 0);
            this.p1OptionHighlights.push(p1Hl);
            container.add(p1Hl);
            const p2Hl = scene.add.rectangle(x, y, SLOT_W + 4, SLOT_H + 4, 0xff0055, 0).setOrigin(0.5);
            p2Hl.setStrokeStyle(2, 0xff0055, 0);
            this.p2OptionHighlights.push(p2Hl);
            container.add(p2Hl);

            if (!isTouchDevice() && !locked) {
                slot.setInteractive({ useHandCursor: true });
                slot.on('pointerdown', () => {
                    // click selects for P1 by default, or P2 if P1 confirmed (simple support)
                    callbacks.onP1OptionClick(i);
                });
                preview.setInteractive({ useHandCursor: true });
                preview.on('pointerdown', () => callbacks.onP1OptionClick(i));
            }
        }

        this.simultaneousBottomPrompt = scene.add.text(GAME_WIDTH / 2, 510, 'PRESS ESC TO GO BACK', {
            fontFamily: RETRO_FONT, fontSize: 9, color: '#666666', letterSpacing: 2
        }).setOrigin(0.5);
        container.add(this.simultaneousBottomPrompt);
    }
}
