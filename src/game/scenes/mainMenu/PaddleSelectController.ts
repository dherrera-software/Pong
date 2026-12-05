/** Máquina de estados de la selección simultánea de paletas (P1 + P2). */
import { playSfx } from '../../audio/sound';
import type { GameSettings, PaddleSkin } from '../../types';
import { updatePaddleSelectTouchStatus } from '../../ui/touch-controls';
import type { MenuStateStore } from './menuState';
import { PADDLE_SKINS } from './menuState';
import type { MenuDecorations } from './MenuDecorations';
import type { PaddleSelectView } from './PaddleSelectView';

const SKINS: PaddleSkin[] = PADDLE_SKINS;
const COLS = 7;
const ROWS = 2;
const SLOT_COUNT = 14;

export class PaddleSelectController {
    constructor(
        private scene: Phaser.Scene,
        private store: MenuStateStore,
        private view: PaddleSelectView,
        private decorations: MenuDecorations,
        private onBackToMatchType: () => void,
        private onStartGame: (settings: GameSettings) => void
    ) {}

    private moveIndex(current: number, dx: number, dy: number): number {
        const row = Math.floor(current / COLS);
        const col = current % COLS;
        let nextRow = row + dy;
        let nextCol = col + dx;
        if (nextRow < 0) nextRow = ROWS - 1;
        if (nextRow >= ROWS) nextRow = 0;
        if (nextCol < 0) nextCol = COLS - 1;
        if (nextCol >= COLS) nextCol = 0;
        const next = nextRow * COLS + nextCol;
        return next < SLOT_COUNT ? next : current;
    }

    private isSelectable(index: number): boolean {
        return index >= 0 && index < SKINS.length;
    }

    navigateP1(dx: number, dy: number = 0): void {
        if (this.store.p1Confirmed) return;
        let next = this.store.p1SkinIndex;
        for (let i = 0; i < SLOT_COUNT; i++) {
            next = this.moveIndex(next, dx, dy);
            if (this.isSelectable(next)) break;
        }
        if (!this.isSelectable(next) || next === this.store.p1SkinIndex) return;
        playSfx(this.scene, 'button_hover');
        this.store.p1SkinIndex = next;
        this.updateUI();
    }

    navigateP2(dx: number, dy: number = 0): void {
        if (this.store.p2Confirmed) return;
        let next = this.store.p2SkinIndex;
        for (let i = 0; i < SLOT_COUNT; i++) {
            next = this.moveIndex(next, dx, dy);
            if (this.isSelectable(next)) break;
        }
        if (!this.isSelectable(next) || next === this.store.p2SkinIndex) return;
        playSfx(this.scene, 'button_hover');
        this.store.p2SkinIndex = next;
        this.updateUI();
    }

    confirmP1(): void {
        if (this.store.p1Confirmed) return;
        if (this.store.p1SkinIndex === this.store.p2SkinIndex && this.store.p2Confirmed) {
            playSfx(this.scene, 'wall_bounce');
            this.scene.cameras.main.shake(120, 0.005);
            return;
        }
        playSfx(this.scene, 'button_click');
        this.store.p1Confirmed = true;
        this.updateUI();
        this.checkBothPlayersReady();
    }

    unconfirmP1(): void {
        if (!this.store.p1Confirmed) return;
        playSfx(this.scene, 'button_hover');
        this.store.p1Confirmed = false;
        this.updateUI();
    }

    confirmP2(): void {
        if (this.store.p2Confirmed) return;
        if (this.store.p1SkinIndex === this.store.p2SkinIndex && this.store.p1Confirmed) {
            playSfx(this.scene, 'wall_bounce');
            this.scene.cameras.main.shake(120, 0.005);
            return;
        }
        playSfx(this.scene, 'button_click');
        this.store.p2Confirmed = true;
        this.updateUI();
        this.checkBothPlayersReady();
    }

    unconfirmP2(): void {
        if (!this.store.p2Confirmed) return;
        playSfx(this.scene, 'button_hover');
        this.store.p2Confirmed = false;
        this.updateUI();
    }

    selectP1Option(index: number): void {
        if (this.store.p1Confirmed) return;
        this.store.p1SkinIndex = index;
        playSfx(this.scene, 'button_hover');
        this.updateUI();
    }

    selectP2Option(index: number): void {
        if (this.store.p2Confirmed) return;
        this.store.p2SkinIndex = index;
        playSfx(this.scene, 'button_hover');
        this.updateUI();
    }

    reset(): void {
        this.store.p1Confirmed = false;
        this.store.p2Confirmed = false;
    }

    /** El sonido de click lo decide la escena: ESC no lo reproducía, el control táctil sí. */
    handleBack(): void {
        if (this.store.p1Confirmed || this.store.p2Confirmed) {
            this.reset();
            this.updateUI();
        } else {
            this.onBackToMatchType();
        }
    }

    updateUI(): void {
        const p1Skin = SKINS[this.store.p1SkinIndex];
        const p2Skin = SKINS[this.store.p2SkinIndex];

        this.decorations.setAuraSkins(p1Skin, p2Skin);

        this.view.p1OptionTexts.forEach((text, i) => {
            const isSelected = this.store.p1SkinIndex === i;
            if (this.store.p1Confirmed && isSelected) {
                text.setColor('#00ff88');
            } else if (isSelected) {
                text.setColor('#00ffff');
            } else {
                text.setColor('#888888');
            }
        });
        this.view.p1OptionHighlights.forEach((highlight, i) => {
            const isSelected = this.store.p1SkinIndex === i;
            const color = this.store.p1Confirmed && isSelected ? 0x00ff88 : 0x00ffff;
            highlight.setFillStyle(color, isSelected ? 0.12 : 0);
            highlight.setStrokeStyle(1, color, isSelected ? 0.45 : 0);
        });
        const p1Highlight = this.view.p1OptionHighlights[this.store.p1SkinIndex];
        if (p1Highlight && this.view.p1CursorArrow) {
            this.view.p1CursorArrow.setPosition(p1Highlight.x - (p1Highlight.width / 2) - 14, p1Highlight.y);
            this.view.p1CursorArrow.setColor(this.store.p1Confirmed ? '#00ff88' : '#00ffff');
        }
        if (this.view.p1ReadyText) {
            this.view.p1ReadyText.setText(this.store.p1Confirmed ? 'CONFIRMED!' : 'READY: SPACE');
            this.view.p1ReadyText.setColor(this.store.p1Confirmed ? '#00ff88' : '#888888');
        }

        this.view.p2OptionTexts.forEach((text, i) => {
            const isSelected = this.store.p2SkinIndex === i;
            if (this.store.p2Confirmed && isSelected) {
                text.setColor('#00ff88');
            } else if (isSelected) {
                text.setColor('#ff0055');
            } else {
                text.setColor('#888888');
            }
        });
        this.view.p2OptionHighlights.forEach((highlight, i) => {
            const isSelected = this.store.p2SkinIndex === i;
            const color = this.store.p2Confirmed && isSelected ? 0x00ff88 : 0xff0055;
            highlight.setFillStyle(color, isSelected ? 0.12 : 0);
            highlight.setStrokeStyle(1, color, isSelected ? 0.45 : 0);
        });
        const p2Highlight = this.view.p2OptionHighlights[this.store.p2SkinIndex];
        if (p2Highlight && this.view.p2CursorArrow) {
            this.view.p2CursorArrow.setPosition(p2Highlight.x - (p2Highlight.width / 2) - 14, p2Highlight.y);
            this.view.p2CursorArrow.setColor(this.store.p2Confirmed ? '#00ff88' : '#ff0055');
        }
        if (this.view.p2ReadyText) {
            this.view.p2ReadyText.setText(this.store.p2Confirmed ? 'CONFIRMED!' : 'READY: ENTER');
            this.view.p2ReadyText.setColor(this.store.p2Confirmed ? '#00ff88' : '#888888');
        }

        if (this.store.p1SkinIndex === this.store.p2SkinIndex) {
            this.view.simultaneousBottomPrompt?.setText('CANNOT CHOOSE THE SAME PADDLE STYLE!');
            this.view.simultaneousBottomPrompt?.setColor('#ff4d00');
        } else if (this.store.p1Confirmed && !this.store.p2Confirmed) {
            this.view.simultaneousBottomPrompt?.setText('WAITING FOR PLAYER 2...');
            this.view.simultaneousBottomPrompt?.setColor('#c8ff00');
        } else if (!this.store.p1Confirmed && this.store.p2Confirmed) {
            this.view.simultaneousBottomPrompt?.setText('WAITING FOR PLAYER 1...');
            this.view.simultaneousBottomPrompt?.setColor('#c8ff00');
        } else if (this.store.p1Confirmed && this.store.p2Confirmed) {
            this.view.simultaneousBottomPrompt?.setText('BOTH READY! STARTING MATCH...');
            this.view.simultaneousBottomPrompt?.setColor('#00ff88');
        } else {
            this.view.simultaneousBottomPrompt?.setText('PRESS ESC TO GO BACK');
            this.view.simultaneousBottomPrompt?.setColor('#666666');
        }

        // Sincronizar estado en los botones táctiles de móvil
        updatePaddleSelectTouchStatus(this.store.p1Confirmed, this.store.p2Confirmed);
    }

    private checkBothPlayersReady(): void {
        if (this.store.p1Confirmed && this.store.p2Confirmed) {
            if (this.store.p1SkinIndex === this.store.p2SkinIndex) {
                playSfx(this.scene, 'wall_bounce');
                this.scene.cameras.main.shake(150, 0.008);
                this.store.p2Confirmed = false;
                this.updateUI();
                return;
            }

            const paddleSkinP1 = SKINS[this.store.p1SkinIndex];
            const paddleSkinP2 = SKINS[this.store.p2SkinIndex];

            this.scene.time.delayedCall(300, () => {
                this.decorations.destroyAuras();
                this.onStartGame({
                    mode: 'local',
                    matchType: this.store.selectedMatchType,
                    paddleSkinP1,
                    paddleSkinP2
                });
            });
        }
    }
}
