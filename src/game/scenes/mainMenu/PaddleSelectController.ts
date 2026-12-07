/** Máquina de estados de la selección simultánea de paletas (P1 + P2). */
import { playSfx } from '../../audio/sound';
import type { GameSettings, PaddleSkin } from '../../types';
import { updatePaddleSelectTouchStatus } from '../../ui/touch-controls';
import type { MenuStateStore } from './menuState';
import { PADDLE_SKINS } from './menuState';
import type { MenuDecorations } from './MenuDecorations';
import { P1_ACCENT, P2_ACCENT, type PaddleSelectView } from './PaddleSelectView';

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
        if (this.store.p1Confirmed) {
            if (!this.store.p2Confirmed) {
                this.selectP2Option(index);
            }
            return;
        }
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

        this.view.updateCardSkin(this.view.p1Card, p1Skin);
        this.view.updateCardStatus(this.view.p1Card, this.store.p1Confirmed);
        this.view.updateCardSkin(this.view.p2Card, p2Skin);
        this.view.updateCardStatus(this.view.p2Card, this.store.p2Confirmed);

        const sameSlot = this.store.p1SkinIndex === this.store.p2SkinIndex;

        this.view.slots.forEach((slot, i) => {
            const isP1 = this.store.p1SkinIndex === i;
            const isP2 = this.store.p2SkinIndex === i;

            if (isP1 && isP2) {
                slot.box.setFillStyle(0x1f141d, 1);
                slot.box.setStrokeStyle(2, 0xff4d00, 1);
                slot.labelText.setColor('#ffffff');
            } else if (isP1) {
                slot.box.setFillStyle(0x0c1b24, 1);
                slot.box.setStrokeStyle(1.5, P1_ACCENT, 1);
                slot.labelText.setColor('#ffffff');
            } else if (isP2) {
                slot.box.setFillStyle(0x21111c, 1);
                slot.box.setStrokeStyle(1.5, P2_ACCENT, 1);
                slot.labelText.setColor('#ffffff');
            } else {
                slot.box.setFillStyle(0x0d1019, 1);
                slot.box.setStrokeStyle(1, 0x2c3242, 1);
                slot.labelText.setColor('#cbd5e1');
            }
        });

        const p1Slot = this.view.slots[this.store.p1SkinIndex];
        const p2Slot = this.view.slots[this.store.p2SkinIndex];
        if (p1Slot) {
            this.view.p1SlotBadge.setPosition(
                sameSlot ? p1Slot.x - 15 : p1Slot.x,
                p1Slot.y - this.view.slotHalfH
            );
        }
        if (p2Slot) {
            this.view.p2SlotBadge.setPosition(
                sameSlot ? p2Slot.x + 15 : p2Slot.x,
                p2Slot.y - this.view.slotHalfH
            );
        }

        if (sameSlot) {
            this.view.simultaneousBottomPrompt.setText('CANNOT CHOOSE THE SAME PADDLE STYLE!');
            this.view.simultaneousBottomPrompt.setColor('#ff4d00');
        } else if (this.store.p1Confirmed && this.store.p2Confirmed) {
            this.view.simultaneousBottomPrompt.setText('BOTH READY! STARTING MATCH...');
            this.view.simultaneousBottomPrompt.setColor('#00ff88');
        } else {
            this.view.simultaneousBottomPrompt.setText('MATCH STARTS AUTOMATICALLY WHEN BOTH ARE READY');
            this.view.simultaneousBottomPrompt.setColor('#9aa3b2');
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
