/** Vista rediseñada de selección simultánea de paletas (P1 + P2 cards + roster 2x7). */
import { GAME_WIDTH, RETRO_FONT } from '../../config/gameplay';
import type { PaddleSkin } from '../../types';
import { isTouchDevice } from '../../ui/touch-controls';
import { PADDLE_SKIN_LABELS, PADDLE_SKINS } from './menuState';

export interface PaddleSelectViewCallbacks {
    onP1OptionClick(index: number): void;
    onP2OptionClick(index: number): void;
    onBackClick(): void;
}

export interface PlayerCardRefs {
    readonly accentColor: number;
    readonly accentHex: string;
    readonly rightX: number;
    readonly topY: number;
    readonly paddleX: number;
    readonly paddleY: number;
    readonly borderRect: Phaser.GameObjects.Rectangle;
    readonly statusBg: Phaser.GameObjects.Rectangle;
    readonly statusText: Phaser.GameObjects.Text;
    readonly paddleGraphics: Phaser.GameObjects.Graphics;
    readonly skinNameText: Phaser.GameObjects.Text;
}

export interface RosterSlotRefs {
    readonly x: number;
    readonly y: number;
    readonly box: Phaser.GameObjects.Rectangle;
    readonly labelText: Phaser.GameObjects.Text;
}

export const ROSTER_SLOT_COUNT = 14;
export const P1_ACCENT = 0x35d7ff;
export const P1_ACCENT_HEX = '#35d7ff';
export const P2_ACCENT = 0xff6fb1;
export const P2_ACCENT_HEX = '#ff6fb1';
export const LIME_ACCENT = 0xc8ff00;
export const LIME_ACCENT_HEX = '#c8ff00';

const COLS = 7;
const SLOT_W = 84;
const SLOT_H = 74;
const GAP_X = 10;
const GAP_Y = 14;
const GRID_W = COLS * SLOT_W + (COLS - 1) * GAP_X;
const GRID_LEFT = (GAME_WIDTH - GRID_W) / 2;
const GRID_TOP = 286;

const CARD_GAP = 16;
const CARD_W = (GRID_W - CARD_GAP) / 2;
const CARD_H = 168;
const CARD_TOP = 92;

const CARD_BG = 0x0c0f18;
const SLOT_BG = 0x0d1019;
const SLOT_BORDER = 0x2c3242;

const SKIN_COLORS: Record<PaddleSkin, number> = {
    white: 0xf0f4f8,
    brown: 0x9b7647,
    yellow: 0xf7cf28,
    gray: 0x9aa6b5,
    cyan: 0x1ee3ff,
    pink: 0xff6fb1,
    green: 0x34d38b,
    red: 0xf0444d,
    black: 0x0b0d13,
    purple: 0xa78bfa,
    gold: 0xf59e0b,
    orange: 0xf97316,
    dark_green: 0x187947,
    blue: 0x3b82f6
};

interface HintSegment {
    text: string;
    color: string;
}

/** Dibuja una paleta retro con bandas horizontales sutiles (y borde visible para negro). */
export function drawRetroPaddle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    skin: PaddleSkin
): void {
    g.clear();
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy - h / 2);
    const baseColor = SKIN_COLORS[skin] ?? 0xffffff;

    g.fillStyle(baseColor, 1);
    g.fillRect(x, y, w, h);

    if (skin === 'black') {
        g.fillStyle(0x9aa3b2, 1);
        g.fillRect(x, y, w, h);
        g.fillStyle(baseColor, 1);
        g.fillRect(x + 1, y + 1, w - 2, h - 2);
        return;
    }

    // Sutil relieve retro en el borde izquierdo y líneas horizontales
    g.fillStyle(0xffffff, 0.2);
    g.fillRect(x, y, 2, h);

    g.fillStyle(0x000000, 0.18);
    for (let sy = y + 3; sy < y + h - 1; sy += 4) {
        g.fillRect(x, sy, w, 1);
    }
}

export class PaddleSelectView {
    readonly p1Card: PlayerCardRefs;
    readonly p2Card: PlayerCardRefs;
    readonly slots: RosterSlotRefs[] = [];
    readonly p1SlotBadge: Phaser.GameObjects.Container;
    readonly p2SlotBadge: Phaser.GameObjects.Container;
    readonly simultaneousBottomPrompt: Phaser.GameObjects.Text;
    readonly slotHalfH = SLOT_H / 2;

    constructor(
        private scene: Phaser.Scene,
        private container: Phaser.GameObjects.Container,
        private callbacks: PaddleSelectViewCallbacks
    ) {
        const title = scene.add.text(GAME_WIDTH / 2, 44, 'CHOOSE YOUR PADDLE', {
            fontFamily: RETRO_FONT,
            fontSize: 22,
            color: LIME_ACCENT_HEX,
            letterSpacing: 3
        }).setOrigin(0.5);
        container.add(title);

        this.p1Card = this.createPlayerCard(
            GRID_LEFT,
            'P1',
            P1_ACCENT,
            P1_ACCENT_HEX,
            [
                { text: 'W/S', color: P1_ACCENT_HEX },
                { text: ' MOVE · ', color: '#9aa3b2' },
                { text: 'SPACE', color: LIME_ACCENT_HEX },
                { text: ' READY', color: '#9aa3b2' }
            ]
        );

        this.p2Card = this.createPlayerCard(
            GRID_LEFT + CARD_W + CARD_GAP,
            'P2',
            P2_ACCENT,
            P2_ACCENT_HEX,
            [
                { text: 'UP/DOWN', color: P2_ACCENT_HEX },
                { text: ' MOVE · ', color: '#9aa3b2' },
                { text: 'ENTER', color: LIME_ACCENT_HEX },
                { text: ' READY', color: '#9aa3b2' }
            ]
        );

        this.buildRosterGrid();

        this.p1SlotBadge = this.createSlotBadge('P1', P1_ACCENT);
        this.p2SlotBadge = this.createSlotBadge('P2', P2_ACCENT);

        this.simultaneousBottomPrompt = scene.add.text(
            GAME_WIDTH / 2,
            480,
            'MATCH STARTS AUTOMATICALLY WHEN BOTH ARE READY',
            {
                fontFamily: RETRO_FONT,
                fontSize: 8,
                color: '#9aa3b2',
                letterSpacing: 1
            }
        ).setOrigin(0.5);
        container.add(this.simultaneousBottomPrompt);

        this.createBackButton();
    }

    updateCardStatus(card: PlayerCardRefs, ready: boolean): void {
        if (ready) {
            const badgeW = 70;
            card.statusBg.setSize(badgeW, 22);
            card.statusBg.setPosition(card.rightX - 14 - badgeW / 2, card.topY + 23);
            card.statusBg.setFillStyle(LIME_ACCENT, 1);
            card.statusBg.setStrokeStyle(1, LIME_ACCENT, 1);
            card.statusText.setPosition(card.statusBg.x, card.statusBg.y);
            card.statusText.setText('READY');
            card.statusText.setColor('#0a0c10');
        } else {
            const badgeW = 104;
            card.statusBg.setSize(badgeW, 22);
            card.statusBg.setPosition(card.rightX - 14 - badgeW / 2, card.topY + 23);
            card.statusBg.setFillStyle(CARD_BG, 1);
            card.statusBg.setStrokeStyle(1, card.accentColor, 0.55);
            card.statusText.setPosition(card.statusBg.x, card.statusBg.y);
            card.statusText.setText('SELECTING');
            card.statusText.setColor(card.accentHex);
        }
    }

    updateCardSkin(card: PlayerCardRefs, skin: PaddleSkin): void {
        drawRetroPaddle(card.paddleGraphics, card.paddleX, card.paddleY, 16, 74, skin);
        card.skinNameText.setText(PADDLE_SKIN_LABELS[skin] ?? skin.toUpperCase());
    }

    private createPlayerCard(
        leftX: number,
        playerLabel: 'P1' | 'P2',
        accentColor: number,
        accentHex: string,
        hintParts: HintSegment[]
    ): PlayerCardRefs {
        const centerX = leftX + CARD_W / 2;
        const centerY = CARD_TOP + CARD_H / 2;
        const rightX = leftX + CARD_W;

        const borderRect = this.scene.add.rectangle(centerX, centerY, CARD_W, CARD_H, CARD_BG, 1).setOrigin(0.5);
        borderRect.setStrokeStyle(1.5, accentColor, 0.95);
        this.container.add(borderRect);

        const tagBg = this.scene.add.rectangle(leftX + 14 + 19, CARD_TOP + 23, 38, 22, accentColor, 1).setOrigin(0.5);
        const tagText = this.scene.add.text(tagBg.x, tagBg.y, playerLabel, {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#0a0c10'
        }).setOrigin(0.5);
        this.container.add([tagBg, tagText]);

        const statusBg = this.scene.add.rectangle(rightX - 14 - 52, CARD_TOP + 23, 104, 22, CARD_BG, 1).setOrigin(0.5);
        statusBg.setStrokeStyle(1, accentColor, 0.55);
        const statusText = this.scene.add.text(statusBg.x, statusBg.y, 'SELECTING', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: accentHex
        }).setOrigin(0.5);
        this.container.add([statusBg, statusText]);

        const paddleX = centerX - 44;
        const paddleY = CARD_TOP + 82;
        const paddleGraphics = this.scene.add.graphics();
        this.container.add(paddleGraphics);

        const infoX = centerX - 18;
        const colorCaption = this.scene.add.text(infoX, CARD_TOP + 69, 'COLOR', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#9aa3b2',
            letterSpacing: 1
        }).setOrigin(0, 0.5);
        const skinNameText = this.scene.add.text(infoX, CARD_TOP + 92, '', {
            fontFamily: RETRO_FONT,
            fontSize: 15,
            color: '#ffffff',
            letterSpacing: 1
        }).setOrigin(0, 0.5);
        this.container.add([colorCaption, skinNameText]);

        this.createInlineHint(centerX, CARD_TOP + 145, hintParts);

        return {
            accentColor,
            accentHex,
            rightX,
            topY: CARD_TOP,
            paddleX,
            paddleY,
            borderRect,
            statusBg,
            statusText,
            paddleGraphics,
            skinNameText
        };
    }

    private createInlineHint(centerX: number, y: number, parts: HintSegment[]): void {
        const texts = parts.map((part) =>
            this.scene.add.text(0, y, part.text, {
                fontFamily: RETRO_FONT,
                fontSize: 7,
                color: part.color
            }).setOrigin(0, 0.5)
        );
        const totalW = texts.reduce((acc, item) => acc + item.width, 0);
        let cursorX = centerX - totalW / 2;
        for (const item of texts) {
            item.setX(cursorX);
            cursorX += item.width;
            this.container.add(item);
        }
    }

    private buildRosterGrid(): void {
        const startX = GRID_LEFT + SLOT_W / 2;
        const startY = GRID_TOP + SLOT_H / 2;

        for (let i = 0; i < ROSTER_SLOT_COUNT; i++) {
            const row = Math.floor(i / COLS);
            const col = i % COLS;
            const x = startX + col * (SLOT_W + GAP_X);
            const y = startY + row * (SLOT_H + GAP_Y);
            const skin = PADDLE_SKINS[i];
            const label = skin ? PADDLE_SKIN_LABELS[skin] : '???';

            const box = this.scene.add.rectangle(x, y, SLOT_W, SLOT_H, SLOT_BG, 1).setOrigin(0.5);
            box.setStrokeStyle(1, SLOT_BORDER, 1);
            this.container.add(box);

            const preview = this.scene.add.graphics();
            if (skin) {
                drawRetroPaddle(preview, x, y - 9, 10, 28, skin);
            }
            this.container.add(preview);

            const labelText = this.scene.add.text(x, y + 21, label, {
                fontFamily: RETRO_FONT,
                fontSize: 7,
                color: '#cbd5e1'
            }).setOrigin(0.5);
            this.container.add(labelText);

            this.slots.push({ x, y, box, labelText });

            if (!isTouchDevice() && skin) {
                box.setInteractive({ useHandCursor: true });
                box.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
                    if (pointer.rightButtonDown()) {
                        this.callbacks.onP2OptionClick(i);
                    } else {
                        this.callbacks.onP1OptionClick(i);
                    }
                });
            }
        }
    }

    private createSlotBadge(label: 'P1' | 'P2', color: number): Phaser.GameObjects.Container {
        const bg = this.scene.add.rectangle(0, 0, 26, 14, color, 1).setOrigin(0.5);
        const txt = this.scene.add.text(0, 0, label, {
            fontFamily: RETRO_FONT,
            fontSize: 7,
            color: '#0a0c10'
        }).setOrigin(0.5);
        const badge = this.scene.add.container(0, 0, [bg, txt]).setDepth(14);
        this.container.add(badge);
        return badge;
    }

    private createBackButton(): void {
        const btnW = 164;
        const btnH = 38;
        const btnX = GAME_WIDTH / 2;
        const btnY = 544;

        const bg = this.scene.add.rectangle(0, 0, btnW, btnH, LIME_ACCENT, 1).setOrigin(0.5);
        const label = this.scene.add.text(0, 0, 'BACK (ESC)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#0a0c10',
            letterSpacing: 1
        }).setOrigin(0.5);

        const button = this.scene.add.container(btnX, btnY, [bg, label]);
        button.setSize(btnW, btnH);
        this.container.add(button);

        if (!isTouchDevice()) {
            button.setInteractive({ useHandCursor: true });
            button.on('pointerover', () => {
                this.scene.tweens.killTweensOf(button);
                this.scene.tweens.add({ targets: button, scaleX: 1.03, scaleY: 1.03, duration: 80, ease: 'Quad.Out' });
            });
            button.on('pointerout', () => {
                this.scene.tweens.killTweensOf(button);
                this.scene.tweens.add({ targets: button, scaleX: 1, scaleY: 1, duration: 80, ease: 'Quad.Out' });
            });
            button.on('pointerdown', () => this.callbacks.onBackClick());
        }
    }
}
