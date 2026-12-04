/**
 * Construcción y referencias de los menús (excepto la selección simultánea de paletas).
 * Toda la geometría, textos y colores se mantienen idénticos al MainMenu original.
 */
import {
    AI_CONFIG,
    DIFFICULTIES,
    GAME_HEIGHT,
    GAME_VERSION,
    GAME_WIDTH,
    RETRO_FONT
} from '../../config/gameplay';
import { getAudioSettings } from '../../audio/sound';
import { isTouchDevice } from '../../ui/touch-controls';
import type { Difficulty } from '../../types';
import { SETTINGS_BACK, SETTINGS_MUSIC, SETTINGS_SFX } from './menuState';

export interface MenuViewCallbacks {
    onItemHover(index: number): void;
    onItemClick(index: number): void;
}

export class MenuView {
    readonly mainContainer: Phaser.GameObjects.Container;
    readonly difficultyContainer: Phaser.GameObjects.Container;
    readonly matchTypeContainer: Phaser.GameObjects.Container;
    readonly paddleSelectContainer: Phaser.GameObjects.Container;
    readonly settingsContainer: Phaser.GameObjects.Container;
    readonly creditsContainer: Phaser.GameObjects.Container;

    readonly cursorArrow: Phaser.GameObjects.Text;
    readonly titleText: Phaser.GameObjects.Text;
    readonly subtitleText: Phaser.GameObjects.Text;
    readonly menuItems: Phaser.GameObjects.Text[] = [];
    readonly difficultyItems: Phaser.GameObjects.Text[] = [];
    readonly difficultyHighlights: Phaser.GameObjects.Rectangle[] = [];
    readonly matchTypeItems: Phaser.GameObjects.Text[] = [];
    readonly matchTypeHighlights: Phaser.GameObjects.Rectangle[] = [];
    readonly settingsItems: Phaser.GameObjects.Text[] = [];
    matchTypeHintText!: Phaser.GameObjects.Text;
    matchTypeSubtitleText!: Phaser.GameObjects.Text;
    blinkText!: Phaser.GameObjects.Text;

    constructor(private scene: Phaser.Scene, private callbacks: MenuViewCallbacks) {
        this.titleText = this.scene.add.text(GAME_WIDTH / 2, 100, 'PONG', {
            fontFamily: RETRO_FONT,
            fontSize: 96,
            color: '#ffffff',
        }).setOrigin(0.5);

        this.subtitleText = this.scene.add.text(GAME_WIDTH / 2, 160, 'RETRO ARCADE EDITION', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#c8ff00',
            letterSpacing: 4
        }).setOrigin(0.5);

        this.mainContainer = this.scene.add.container(0, 0).setDepth(10);
        this.difficultyContainer = this.scene.add.container(0, 0).setVisible(false).setDepth(10);
        this.matchTypeContainer = this.scene.add.container(0, 0).setVisible(false).setDepth(10);
        this.paddleSelectContainer = this.scene.add.container(0, 0).setVisible(false).setDepth(10);
        this.settingsContainer = this.scene.add.container(0, 0).setVisible(false).setDepth(10);
        this.creditsContainer = this.scene.add.container(0, 0).setVisible(false).setDepth(10);

        this.cursorArrow = this.scene.add.text(0, 0, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 18,
            color: '#ffffff'
        }).setOrigin(0.5).setDepth(11);

        this.buildMainMenu();
        this.buildDifficultyMenu();
        this.buildMatchTypeMenu();
        this.buildSettingsMenu();
        this.buildCreditsMenu();
    }

    /** Textos que en el original se creaban después de las paletas decorativas. */
    createFooter(): void {
        this.blinkText = this.scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 80, 'PRESS ENTER TO START', {
            fontFamily: RETRO_FONT,
            fontSize: 10,
            color: '#888888',
            letterSpacing: 2
        }).setOrigin(0.5);

        this.scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 45, '\u00A9 2026 PHASER PONG', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#666666',
            letterSpacing: 2
        }).setOrigin(0.5);
    }

    private bindItem(text: Phaser.GameObjects.Text, index: number): void {
        if (isTouchDevice()) return;

        text.setInteractive({ useHandCursor: true });
        text.on('pointerover', () => this.callbacks.onItemHover(index));
        text.on('pointerdown', () => this.callbacks.onItemClick(index));
    }

    private addPanel(container: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
        const g = this.scene.add.graphics();
        g.fillStyle(0x060a0e, 0.58);
        g.fillRoundedRect(x, y, w, h, 18);
        g.lineStyle(2, 0x2f4650, 0.9);
        g.strokeRoundedRect(x, y, w, h, 18);
        g.lineStyle(1, 0xffffff, 0.04);
        g.strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, 14);
        g.lineStyle(2, 0xc8ff00, 0.28);
        g.lineBetween(x + 12, y + 12, x + 34, y + 12);
        g.lineBetween(x + 12, y + 12, x + 12, y + 34);
        g.lineBetween(x + w - 12, y + 12, x + w - 34, y + 12);
        g.lineBetween(x + w - 12, y + 12, x + w - 12, y + 34);
        container.add(g);
        return g;
    }

    private addPanelHeader(container: Phaser.GameObjects.Container, title: string, subtitle: string, _panel: Phaser.GameObjects.Graphics): void {
        const centerX = GAME_WIDTH / 2;
        const titleY = 232;
        container.add(this.scene.add.text(centerX, titleY, title, {
            fontFamily: RETRO_FONT, fontSize: 14, color: '#c8ff00', letterSpacing: 3
        }).setOrigin(0.5));
        container.add(this.scene.add.text(centerX, titleY + 24, subtitle, {
            fontFamily: RETRO_FONT, fontSize: 8, color: '#888888', letterSpacing: 1
        }).setOrigin(0.5));
    }

    private buildMainMenu(): void {
        const menuLabels = ['1 PLAYER', '2 PLAYERS', 'SETTINGS', 'CREDITS'];
        const startY = 250;
        const spacingY = 46;

        this.menuItems.length = 0;

        menuLabels.forEach((label, index) => {
            const text = this.scene.add.text(GAME_WIDTH / 2, startY + index * spacingY, label, {
                fontFamily: RETRO_FONT,
                fontSize: 20,
                color: '#ffffff'
            }).setOrigin(0.5);

            this.bindItem(text, index);

            this.menuItems.push(text);
            this.mainContainer.add(text);
        });
    }

    private buildDifficultyMenu(): void {
        const panel = this.addPanel(this.difficultyContainer, 170, 198, 460, 320);
        this.addPanelHeader(this.difficultyContainer, 'SELECT DIFFICULTY', '1 PLAYER SETUP', panel);

        const diffOptions = [...DIFFICULTIES, 'BACK'];
        const startY = 292;
        const spacingY = 46;
        this.difficultyItems.length = 0;
        this.difficultyHighlights.length = 0;

        diffOptions.forEach((opt, index) => {
            const isBack = opt === 'BACK';
            const y = startY + index * spacingY;
            const highlight = this.scene.add.rectangle(GAME_WIDTH / 2, y, 320, 34, 0xc8ff00, 0).setOrigin(0.5);
            highlight.setStrokeStyle(1, 0xc8ff00, 0);
            this.difficultyHighlights.push(highlight);
            this.difficultyContainer.add(highlight);

            const label = isBack ? 'BACK' : AI_CONFIG[opt as Difficulty].label;
            const text = this.scene.add.text(GAME_WIDTH / 2, y, label, {
                fontFamily: RETRO_FONT,
                fontSize: 18,
                color: isBack ? '#888888' : '#ffffff'
            }).setOrigin(0.5);
            this.bindItem(text, index);
            this.difficultyItems.push(text);
            this.difficultyContainer.add(text);
        });
    }

    private buildMatchTypeMenu(): void {
        const panel = this.addPanel(this.matchTypeContainer, 150, 198, 500, 320);
        this.addPanelHeader(this.matchTypeContainer, 'SELECT GAME MODE', 'CHOOSE YOUR MATCH RULES', panel);

        const options = ['CLASSIC (1 MIN)', 'BEST OF 3', 'TENNIS (FIRST TO 6)', 'BACK'];
        const startY = 292;
        const spacingY = 46;
        this.matchTypeItems.length = 0;
        this.matchTypeHighlights.length = 0;

        options.forEach((label, index) => {
            const isBack = label === 'BACK';
            const y = startY + index * spacingY;
            const highlight = this.scene.add.rectangle(GAME_WIDTH / 2, y, 360, 34, 0xc8ff00, 0).setOrigin(0.5);
            highlight.setStrokeStyle(1, 0xc8ff00, 0);
            this.matchTypeHighlights.push(highlight);
            this.matchTypeContainer.add(highlight);

            const text = this.scene.add.text(GAME_WIDTH / 2, y, label, {
                fontFamily: RETRO_FONT,
                fontSize: 16,
                color: isBack ? '#888888' : '#ffffff'
            }).setOrigin(0.5);
            this.bindItem(text, index);
            this.matchTypeItems.push(text);
            this.matchTypeContainer.add(text);
        });

        this.matchTypeHintText = this.scene.add.text(GAME_WIDTH / 2, 492, '', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        this.matchTypeContainer.add(this.matchTypeHintText);
    }

    private buildSettingsMenu(): void {
        const title = this.scene.add.text(GAME_WIDTH / 2, 230, 'SETTINGS', {
            fontFamily: RETRO_FONT,
            fontSize: 13,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);

        this.settingsContainer.add(title);

        const startY = 285;
        const spacingY = 44;

        this.settingsItems.length = 0;

        for (let i = 0; i < 3; i++) {
            const text = this.scene.add.text(GAME_WIDTH / 2, startY + i * spacingY, '', {
                fontFamily: RETRO_FONT,
                fontSize: 16,
                color: i === SETTINGS_BACK ? '#888888' : '#ffffff'
            }).setOrigin(0.5);

            this.settingsItems.push(text);
            this.settingsContainer.add(text);
        }

        const hint = this.scene.add.text(GAME_WIDTH / 2, 450, 'LEFT / RIGHT: ADJUST   ESC: BACK', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#666666',
            letterSpacing: 1
        }).setOrigin(0.5);

        this.settingsContainer.add(hint);

        this.refreshSettingsLabels();
    }

    private buildCreditsMenu(): void {
        const centerX = GAME_WIDTH / 2;

        const lines: Array<{ text: string; y: number; size: number; color: string }> = [
            { text: 'CREDITS', y: 92, size: 14, color: '#c8ff00' },
            { text: 'PONG', y: 142, size: 30, color: '#ffffff' },
            { text: 'RETRO ARCADE EDITION', y: 178, size: 9, color: '#c8ff00' },
            { text: 'DESIGN, PROGRAMMING & ART', y: 228, size: 9, color: '#c8ff00' },
            { text: 'Diego Herrera', y: 250, size: 9, color: '#ffffff' },
            { text: 'BUILT WITH', y: 292, size: 9, color: '#c8ff00' },
            { text: 'Phaser 4 - TypeScript - Vite', y: 314, size: 8, color: '#ffffff' },
            { text: 'FONT', y: 356, size: 9, color: '#c8ff00' },
            { text: '"Press Start 2P"', y: 378, size: 8, color: '#ffffff' },
            { text: 'SIL Open Font License', y: 396, size: 8, color: '#ffffff' },
            { text: 'PONG \u00A9 2026', y: 444, size: 9, color: '#888888' },
            { text: `Version ${GAME_VERSION}`, y: 466, size: 9, color: '#888888' },
            { text: 'PRESS ESC / ENTER TO RETURN', y: 532, size: 8, color: '#666666' }
        ];

        lines.forEach((line) => {
            const text = this.scene.add.text(centerX, line.y, line.text, {
                fontFamily: RETRO_FONT,
                fontSize: line.size,
                color: line.color,
                letterSpacing: 1
            }).setOrigin(0.5);

            this.creditsContainer.add(text);
        });
    }

    refreshSettingsLabels(): void {
        const settings = getAudioSettings();

        this.settingsItems[SETTINGS_MUSIC]?.setText(`MUSIC VOLUME  ${settings.musicVolume}%`);
        this.settingsItems[SETTINGS_SFX]?.setText(`SFX VOLUME  ${settings.sfxVolume}%`);
        this.settingsItems[SETTINGS_BACK]?.setText('BACK');
    }
}
