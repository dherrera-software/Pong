import { GAME_HEIGHT, GAME_WIDTH, RETRO_FONT } from '../config/gameplay';
import type { PauseStatePayload } from './client';

export function formatOnlinePauseStatus(
    state: PauseStatePayload,
    localPlayer: 1 | 2
): { text: string; color: string } {
    const localResume = localPlayer === 1 ? Boolean(state.resumeP1) : Boolean(state.resumeP2);
    const rivalResume = localPlayer === 1 ? Boolean(state.resumeP2) : Boolean(state.resumeP1);
    const localRematch = localPlayer === 1 ? Boolean(state.rematchP1) : Boolean(state.rematchP2);
    const rivalRematch = localPlayer === 1 ? Boolean(state.rematchP2) : Boolean(state.rematchP1);

    if (localRematch) return { text: 'WAITING FOR RIVAL FOR REMATCH...', color: '#ffe600' };
    if (localResume) return { text: 'WAITING FOR RIVAL TO RESUME...', color: '#ffe600' };
    if (rivalRematch) return { text: 'RIVAL WANTS A REMATCH!', color: '#00ff88' };
    if (rivalResume) return { text: 'RIVAL WANTS TO RESUME!', color: '#00ff88' };
    return { text: '', color: '#888888' };
}

export function createGuestDisconnectOverlay(
    scene: Phaser.Scene,
    nickname: string
): Phaser.GameObjects.Container {
    const overlay = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.78).setOrigin(0);
    const panel = scene.add.rectangle(400, 300, 520, 220, 0x080b18, 0.94).setStrokeStyle(2, 0xff4d6d, 0.85);
    const title = scene.add.text(400, 255, `${nickname.toUpperCase()} DISCONNECTED`, {
        fontFamily: RETRO_FONT, fontSize: 16, color: '#ff99ac',
    }).setOrigin(0.5);
    const hint = scene.add.text(400, 315, 'PRESS ENTER / ESC TO RETURN', {
        fontFamily: RETRO_FONT, fontSize: 9, color: '#cbd5e1',
    }).setOrigin(0.5);
    return scene.add.container(0, 0, [overlay, panel, title, hint]).setDepth(120);
}

export class GuestCountdownOverlay {
    private bg?: Phaser.GameObjects.Rectangle;
    private text?: Phaser.GameObjects.Text;

    constructor(private readonly scene: Phaser.Scene) {}

    public sync(visible: boolean, label: string): void {
        if (!visible) {
            this.destroy();
            return;
        }
        if (!this.bg) {
            this.bg = this.scene.add.rectangle(400, 300, 160, 140, 0x000000, 0.85)
                .setStrokeStyle(2, 0xffffff, 0.4).setDepth(50);
        }
        if (!this.text) {
            this.text = this.scene.add.text(400, 300, label, {
                fontFamily: RETRO_FONT, fontSize: 72, color: '#ffffff',
            }).setOrigin(0.5).setDepth(51);
        } else if (this.text.text !== label) {
            this.text.setText(label);
        }
    }

    public destroy(): void {
        this.text?.destroy();
        this.bg?.destroy();
        this.text = undefined;
        this.bg = undefined;
    }
}

