import { Math as PhaserMath, Scene } from 'phaser';
import { VOLUME_STEP } from '../audio/settings';
import { getAudioSettings, playMusic, playSfx, setMusicVolume, setSfxVolume } from '../audio/sound';
import { AI_CONFIG, BALL_RADIUS, DIFFICULTIES, GAME_HEIGHT, GAME_VERSION, GAME_WIDTH, RETRO_FONT } from '../config/gameplay';
import type { Difficulty, GameSettings, MatchType, PaddleSkin } from '../types';
import { bindFullscreenKey, createGameTextures } from '../ui/neon';
import {
    hideNavigationControls,
    showNavigationControls,
    hidePaddleSelectTouchControls,
    showPaddleSelectTouchControls,
    updatePaddleSelectTouchStatus,
    isTouchDevice
} from '../ui/touch-controls';
import { PaddleKiAura } from '../effects/paddle-aura';
import { BallTrail } from '../effects/ball-trail';

type MenuState = 'main' | 'difficulty' | 'matchType' | 'paddleSelect' | 'settings' | 'credits';

const SETTINGS_MUSIC = 0;
const SETTINGS_SFX = 1;
const SETTINGS_BACK = 2;

export class MainMenu extends Scene {
    private menuState: MenuState = 'main';
    private menuItems: Phaser.GameObjects.Text[] = [];
    private selectedIndex = 0;
    private starting = false;
    private cursorArrow!: Phaser.GameObjects.Text;
    private titleText!: Phaser.GameObjects.Text;
    private subtitleText!: Phaser.GameObjects.Text;

    // Submenús y contenedores
    private mainContainer!: Phaser.GameObjects.Container;
    private difficultyContainer!: Phaser.GameObjects.Container;
    private matchTypeContainer!: Phaser.GameObjects.Container;
    private paddleSelectContainer!: Phaser.GameObjects.Container;
    private settingsContainer!: Phaser.GameObjects.Container;
    private creditsContainer!: Phaser.GameObjects.Container;

    private difficultyItems: Phaser.GameObjects.Text[] = [];
    private matchTypeItems: Phaser.GameObjects.Text[] = [];
    private matchTypeHintText!: Phaser.GameObjects.Text;
    private selectedMatchType: MatchType = 'classic';
    private settingsItems: Phaser.GameObjects.Text[] = [];

    // Selección simultánea de paletas (P1 y P2)
    private p1SkinIndex = 1; // Default: VERDE
    private p2SkinIndex = 2; // Default: CELESTE
    private p1Confirmed = false;
    private p2Confirmed = false;
    private p1ReadyText!: Phaser.GameObjects.Text;
    private p2ReadyText!: Phaser.GameObjects.Text;
    private p1OptionTexts: Phaser.GameObjects.Text[] = [];
    private p2OptionTexts: Phaser.GameObjects.Text[] = [];
    private p1CursorArrow!: Phaser.GameObjects.Text;
    private p2CursorArrow!: Phaser.GameObjects.Text;
    private simultaneousBottomPrompt!: Phaser.GameObjects.Text;

    // Decorative paddles (in-game design) and ball animation (exact in-game neon-ball)
    private decoPaddleLeft!: Phaser.GameObjects.Image;
    private decoPaddleRight!: Phaser.GameObjects.Image;
    private decoAuraLeft!: PaddleKiAura;
    private decoAuraRight!: PaddleKiAura;
    private decoBall!: Phaser.GameObjects.Image;
    private decoBallTrail!: BallTrail;
    private decoBallVx = 220; // px/s
    private decoBallVy = 160; // px/s

    // Blinking text
    private blinkText!: Phaser.GameObjects.Text;
    private blinkTimer = 0;

    constructor() {
        super('MainMenu');
    }

    create(): void {
        this.starting = false;
        this.menuState = 'main';
        this.selectedIndex = 0;
        this.cameras.main.setBackgroundColor(0x000000);
        this.cameras.main.fadeIn(220, 0, 0, 0);
        playMusic(this, 'menu_theme');

        // --- CRT rounded vignette background ---
        this.drawCrtBackground();

        // --- Title "PONG" in big pixel letters ---
        this.titleText = this.add.text(GAME_WIDTH / 2, 100, 'PONG', {
            fontFamily: RETRO_FONT,
            fontSize: 96,
            color: '#ffffff',
        }).setOrigin(0.5);

        // --- Subtitle "RETRO ARCADE EDITION" in accent color ---
        this.subtitleText = this.add.text(GAME_WIDTH / 2, 160, 'RETRO ARCADE EDITION', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#c8ff00',
            letterSpacing: 4
        }).setOrigin(0.5);

        // --- Contenedores de menú ---
        this.mainContainer = this.add.container(0, 0).setDepth(10);
        this.difficultyContainer = this.add.container(0, 0).setVisible(false).setDepth(10);
        this.matchTypeContainer = this.add.container(0, 0).setVisible(false).setDepth(10);
        this.paddleSelectContainer = this.add.container(0, 0).setVisible(false).setDepth(10);
        this.settingsContainer = this.add.container(0, 0).setVisible(false).setDepth(10);
        this.creditsContainer = this.add.container(0, 0).setVisible(false).setDepth(10);

        // --- Cursor arrow ---
        this.cursorArrow = this.add.text(0, 0, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 18,
            color: '#ffffff'
        }).setOrigin(0.5).setDepth(11);

        this.buildMainMenu();
        this.buildDifficultyMenu();
        this.buildMatchTypeMenu();
        this.buildPaddleSelectMenu();
        this.buildSettingsMenu();
        this.buildCreditsMenu();

        this.updateCursor();

        // --- Decorative paddles (mismo diseño y aura que in-game) ---
        createGameTextures(this);
        this.decoPaddleLeft = this.add.image(50, GAME_HEIGHT / 2, 'neon-paddle-p1').setDepth(4);
        this.decoPaddleRight = this.add.image(GAME_WIDTH - 50, GAME_HEIGHT / 2, 'neon-paddle-p2').setDepth(4);
        this.decoAuraLeft = new PaddleKiAura(this, 'white');
        this.decoAuraRight = new PaddleKiAura(this, 'white');

        // --- Decorative ball with trail (exact in-game texture) ---
        this.decoBallTrail = new BallTrail(this, 5, 1);

        this.decoBall = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'neon-ball');
        this.decoBall.setDepth(3);
        this.decoBallVx = 220;
        this.decoBallVy = 160;

        // --- Bottom text: "PRESS ENTER TO START" with blink ---
        this.blinkText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 80, 'PRESS ENTER TO START', {
            fontFamily: RETRO_FONT,
            fontSize: 10,
            color: '#888888',
            letterSpacing: 2
        }).setOrigin(0.5);

        // --- Copyright ---
        this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 45, '\u00A9 2026 PHASER PONG', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#666666',
            letterSpacing: 2
        }).setOrigin(0.5);

        // --- CRT scanline overlay ---
        this.drawCrtScanlines();

        // --- Keyboard controls (navegación por teclado) ---
        bindFullscreenKey(this);
        this.bindKeyboard();

        // --- Controles de navegación táctil para móvil y tablet ---
        this.setupTouchNavigation();
        this.events.once('shutdown', () => {
            hideNavigationControls();
            hidePaddleSelectTouchControls();
            this.decoAuraLeft?.destroy();
            this.decoAuraRight?.destroy();
            this.decoBallTrail?.destroy();
        });
    }

    private setupTouchNavigation(): void {
        showNavigationControls({
            onNavigate: (direction) => {
                if (direction === 'up') this.navigateMenu(-1);
                else if (direction === 'down') this.navigateMenu(1);
                else if (direction === 'left') this.adjustSetting(-1);
                else if (direction === 'right') this.adjustSetting(1);
            },
            onSelect: () => this.handleSelect(),
            onBack: () => {
                if (this.menuState === 'paddleSelect') {
                    playSfx(this, 'button_click');
                    if (this.p1Confirmed || this.p2Confirmed) {
                        this.p1Confirmed = false;
                        this.p2Confirmed = false;
                        this.updateSimultaneousSelectUI();
                    } else {
                        this.switchToMatchTypeMenu();
                    }
                } else if (this.menuState !== 'main') {
                    playSfx(this, 'button_click');
                    this.switchToMainMenu();
                }
            }
        });
    }

    private bindKeyboard(): void {
        // Controles de P1 (W/S para mover, D o ESPACIO para confirmar/cancelar)
        this.input.keyboard?.on('keydown-W', () => {
            if (this.menuState === 'paddleSelect') {
                this.navigateP1Select(-1);
            } else {
                this.navigateMenu(-1);
            }
        });
        this.input.keyboard?.on('keydown-S', () => {
            if (this.menuState === 'paddleSelect') {
                this.navigateP1Select(1);
            } else {
                this.navigateMenu(1);
            }
        });
        this.input.keyboard?.on('keydown-D', () => {
            if (this.menuState === 'paddleSelect') {
                this.confirmP1Select();
            } else {
                this.adjustSetting(1);
            }
        });
        this.input.keyboard?.on('keydown-A', () => {
            if (this.menuState === 'paddleSelect') {
                this.unconfirmP1Select();
            } else {
                this.adjustSetting(-1);
            }
        });

        // Controles de P2 (UP/DOWN para mover, ENTER para confirmar, LEFT para desconfirmar)
        this.input.keyboard?.on('keydown-UP', () => {
            if (this.menuState === 'paddleSelect') {
                this.navigateP2Select(-1);
            } else {
                this.navigateMenu(-1);
            }
        });
        this.input.keyboard?.on('keydown-DOWN', () => {
            if (this.menuState === 'paddleSelect') {
                this.navigateP2Select(1);
            } else {
                this.navigateMenu(1);
            }
        });
        this.input.keyboard?.on('keydown-LEFT', () => {
            if (this.menuState === 'paddleSelect') {
                this.unconfirmP2Select();
            } else {
                this.adjustSetting(-1);
            }
        });
        this.input.keyboard?.on('keydown-RIGHT', () => {
            if (this.menuState === 'paddleSelect') {
                this.confirmP2Select();
            } else {
                this.adjustSetting(1);
            }
        });

        this.input.keyboard?.on('keydown-ENTER', () => {
            if (this.menuState === 'paddleSelect') {
                this.confirmP2Select();
            } else {
                this.handleSelect();
            }
        });

        this.input.keyboard?.on('keydown-SPACE', () => {
            if (this.menuState === 'paddleSelect') {
                this.confirmP1Select();
            } else {
                this.handleSelect();
            }
        });

        this.input.keyboard?.on('keydown-ESC', () => {
            if (this.menuState === 'paddleSelect') {
                if (this.p1Confirmed || this.p2Confirmed) {
                    this.p1Confirmed = false;
                    this.p2Confirmed = false;
                    this.updateSimultaneousSelectUI();
                } else {
                    this.switchToMatchTypeMenu();
                }
            } else if (this.menuState !== 'main') {
                this.switchToMainMenu();
            }
        });
    }

    private buildMainMenu(): void {
        const menuLabels = ['1 PLAYER', '2 PLAYERS', 'SETTINGS', 'CREDITS'];
        const startY = 250;
        const spacingY = 46;

        this.menuItems = [];

        menuLabels.forEach((label, index) => {
            const text = this.add.text(GAME_WIDTH / 2, startY + index * spacingY, label, {
                fontFamily: RETRO_FONT,
                fontSize: 20,
                color: '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                text.setInteractive({ useHandCursor: true });
                text.on('pointerover', () => {
                    if (this.selectedIndex !== index) {
                        playSfx(this, 'button_hover');
                        this.selectedIndex = index;
                        this.updateCursor();
                    }
                });
                text.on('pointerdown', () => {
                    this.selectedIndex = index;
                    this.updateCursor();
                    this.handleSelect();
                });
            }

            this.menuItems.push(text);
            this.mainContainer.add(text);
        });
    }

    private buildDifficultyMenu(): void {
        const title = this.add.text(GAME_WIDTH / 2, 230, 'SELECT DIFFICULTY', {
            fontFamily: RETRO_FONT,
            fontSize: 13,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);

        this.difficultyContainer.add(title);

        const diffOptions = [...DIFFICULTIES, 'BACK'];
        const startY = 275;
        const spacingY = 42;

        this.difficultyItems = [];

        diffOptions.forEach((opt, index) => {
            const isBack = opt === 'BACK';
            const label = isBack ? 'BACK' : AI_CONFIG[opt as Difficulty].label;
            const text = this.add.text(GAME_WIDTH / 2, startY + index * spacingY, label, {
                fontFamily: RETRO_FONT,
                fontSize: 18,
                color: isBack ? '#888888' : '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                text.setInteractive({ useHandCursor: true });
                text.on('pointerover', () => {
                    if (this.selectedIndex !== index) {
                        playSfx(this, 'button_hover');
                        this.selectedIndex = index;
                        this.updateCursor();
                    }
                });
                text.on('pointerdown', () => {
                    this.selectedIndex = index;
                    this.updateCursor();
                    this.handleSelect();
                });
            }

            this.difficultyItems.push(text);
            this.difficultyContainer.add(text);
        });
    }

    private buildMatchTypeMenu(): void {
        const title = this.add.text(GAME_WIDTH / 2, 220, 'SELECT GAME MODE', {
            fontFamily: RETRO_FONT,
            fontSize: 13,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);

        this.matchTypeContainer.add(title);

        const options = [
            'CLASSIC (1 MIN)',
            'BEST OF 3',
            'TENNIS (FIRST TO 6)',
            'BACK'
        ];
        const startY = 265;
        const spacingY = 44;

        this.matchTypeItems = [];

        options.forEach((label, index) => {
            const isBack = label === 'BACK';
            const text = this.add.text(GAME_WIDTH / 2, startY + index * spacingY, label, {
                fontFamily: RETRO_FONT,
                fontSize: 16,
                color: isBack ? '#888888' : '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                text.setInteractive({ useHandCursor: true });
                text.on('pointerover', () => {
                    if (this.selectedIndex !== index) {
                        playSfx(this, 'button_hover');
                        this.selectedIndex = index;
                        this.updateCursor();
                    }
                });
                text.on('pointerdown', () => {
                    this.selectedIndex = index;
                    this.updateCursor();
                    this.handleSelect();
                });
            }

            this.matchTypeItems.push(text);
            this.matchTypeContainer.add(text);
        });

        this.matchTypeHintText = this.add.text(GAME_WIDTH / 2, 455, '', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);

        this.matchTypeContainer.add(this.matchTypeHintText);
    }

    private buildPaddleSelectMenu(): void {
        const title = this.add.text(GAME_WIDTH / 2, 205, 'CHOOSE YOUR PADDLES', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(title);

        const subtitle = this.add.text(GAME_WIDTH / 2, 226, 'BOTH PLAYERS MUST CHOOSE DIFFERENT STYLES', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(subtitle);

        // --- COLUMNA JUGADOR 1 (Izquierda) ---
        const p1Title = this.add.text(230, 252, 'PLAYER 1 (W/S)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#00ffff',
            letterSpacing: 2
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(p1Title);

        this.p1ReadyText = this.add.text(230, 272, 'READY: D / SPACE', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(this.p1ReadyText);

        // Cursor P1
        this.p1CursorArrow = this.add.text(145, 305, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#00ffff'
        }).setOrigin(0.5).setDepth(11);
        this.paddleSelectContainer.add(this.p1CursorArrow);

        // Opciones P1
        const skinNames = ['BLANCA', 'VERDE', 'CELESTE'];
        const startY = 305;
        const spacingY = 36;
        this.p1OptionTexts = [];

        skinNames.forEach((name, i) => {
            const opt = this.add.text(230, startY + i * spacingY, name, {
                fontFamily: RETRO_FONT,
                fontSize: 14,
                color: '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                opt.setInteractive({ useHandCursor: true });
                opt.on('pointerdown', () => {
                    if (this.p1Confirmed) return;
                    this.p1SkinIndex = i;
                    playSfx(this, 'button_hover');
                    this.updateSimultaneousSelectUI();
                });
            }

            this.p1OptionTexts.push(opt);
            this.paddleSelectContainer.add(opt);
        });

        // --- COLUMNA JUGADOR 2 (Derecha) ---
        const p2Title = this.add.text(570, 252, 'PLAYER 2 (\u2191/\u2193)', {
            fontFamily: RETRO_FONT,
            fontSize: 11,
            color: '#ff0055',
            letterSpacing: 2
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(p2Title);

        this.p2ReadyText = this.add.text(570, 272, 'READY: ENTER', {
            fontFamily: RETRO_FONT,
            fontSize: 8,
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(this.p2ReadyText);

        // Cursor P2
        this.p2CursorArrow = this.add.text(485, 305, '\u25B6', {
            fontFamily: RETRO_FONT,
            fontSize: 14,
            color: '#ff0055'
        }).setOrigin(0.5).setDepth(11);
        this.paddleSelectContainer.add(this.p2CursorArrow);

        this.p2OptionTexts = [];
        skinNames.forEach((name, i) => {
            const opt = this.add.text(570, startY + i * spacingY, name, {
                fontFamily: RETRO_FONT,
                fontSize: 14,
                color: '#ffffff'
            }).setOrigin(0.5);

            if (!isTouchDevice()) {
                opt.setInteractive({ useHandCursor: true });
                opt.on('pointerdown', () => {
                    if (this.p2Confirmed) return;
                    this.p2SkinIndex = i;
                    playSfx(this, 'button_hover');
                    this.updateSimultaneousSelectUI();
                });
            }

            this.p2OptionTexts.push(opt);
            this.paddleSelectContainer.add(opt);
        });

        // Prompt inferior
        this.simultaneousBottomPrompt = this.add.text(GAME_WIDTH / 2, 460, 'PRESS ESC TO GO BACK', {
            fontFamily: RETRO_FONT,
            fontSize: 9,
            color: '#666666',
            letterSpacing: 2
        }).setOrigin(0.5);
        this.paddleSelectContainer.add(this.simultaneousBottomPrompt);
    }

    private updateSimultaneousSelectUI(): void {
        const skins: PaddleSkin[] = ['white', 'green', 'cyan'];

        const p1Skin = skins[this.p1SkinIndex];
        const p2Skin = skins[this.p2SkinIndex];

        this.decoAuraLeft?.setSkin(p1Skin);
        this.decoAuraRight?.setSkin(p2Skin);

        // Actualizar textos y cursor P1
        this.p1OptionTexts.forEach((text, i) => {
            const isSelected = this.p1SkinIndex === i;
            if (this.p1Confirmed && isSelected) {
                text.setColor('#00ff88');
            } else if (isSelected) {
                text.setColor('#00ffff');
            } else {
                text.setColor('#888888');
            }
        });
        const p1SelectedText = this.p1OptionTexts[this.p1SkinIndex];
        if (p1SelectedText && this.p1CursorArrow) {
            this.p1CursorArrow.setPosition(p1SelectedText.x - (p1SelectedText.width / 2) - 18, p1SelectedText.y);
            this.p1CursorArrow.setColor(this.p1Confirmed ? '#00ff88' : '#00ffff');
        }
        if (this.p1ReadyText) {
            this.p1ReadyText.setText(this.p1Confirmed ? 'CONFIRMED!' : 'READY: D / SPACE');
            this.p1ReadyText.setColor(this.p1Confirmed ? '#00ff88' : '#888888');
        }

        // Actualizar textos y cursor P2
        this.p2OptionTexts.forEach((text, i) => {
            const isSelected = this.p2SkinIndex === i;
            if (this.p2Confirmed && isSelected) {
                text.setColor('#00ff88');
            } else if (isSelected) {
                text.setColor('#ff0055');
            } else {
                text.setColor('#888888');
            }
        });
        const p2SelectedText = this.p2OptionTexts[this.p2SkinIndex];
        if (p2SelectedText && this.p2CursorArrow) {
            this.p2CursorArrow.setPosition(p2SelectedText.x - (p2SelectedText.width / 2) - 18, p2SelectedText.y);
            this.p2CursorArrow.setColor(this.p2Confirmed ? '#00ff88' : '#ff0055');
        }
        if (this.p2ReadyText) {
            this.p2ReadyText.setText(this.p2Confirmed ? 'CONFIRMED!' : 'READY: ENTER');
            this.p2ReadyText.setColor(this.p2Confirmed ? '#00ff88' : '#888888');
        }

        // Mensaje inferior o alerta de conflicto
        if (this.p1SkinIndex === this.p2SkinIndex) {
            this.simultaneousBottomPrompt?.setText('CANNOT CHOOSE THE SAME PADDLE STYLE!');
            this.simultaneousBottomPrompt?.setColor('#ff4d00');
        } else if (this.p1Confirmed && !this.p2Confirmed) {
            this.simultaneousBottomPrompt?.setText('WAITING FOR PLAYER 2...');
            this.simultaneousBottomPrompt?.setColor('#c8ff00');
        } else if (!this.p1Confirmed && this.p2Confirmed) {
            this.simultaneousBottomPrompt?.setText('WAITING FOR PLAYER 1...');
            this.simultaneousBottomPrompt?.setColor('#c8ff00');
        } else if (this.p1Confirmed && this.p2Confirmed) {
            this.simultaneousBottomPrompt?.setText('BOTH READY! STARTING MATCH...');
            this.simultaneousBottomPrompt?.setColor('#00ff88');
        } else {
            this.simultaneousBottomPrompt?.setText('PRESS ESC TO GO BACK');
            this.simultaneousBottomPrompt?.setColor('#666666');
        }

        // Sincronizar estado en los botones táctiles de móvil
        updatePaddleSelectTouchStatus(this.p1Confirmed, this.p2Confirmed);
    }

    private navigateP1Select(dir: number): void {
        if (this.p1Confirmed) return;
        playSfx(this, 'button_hover');
        this.p1SkinIndex = (this.p1SkinIndex + dir + 3) % 3;
        this.updateSimultaneousSelectUI();
    }

    private navigateP2Select(dir: number): void {
        if (this.p2Confirmed) return;
        playSfx(this, 'button_hover');
        this.p2SkinIndex = (this.p2SkinIndex + dir + 3) % 3;
        this.updateSimultaneousSelectUI();
    }

    private confirmP1Select(): void {
        if (this.p1Confirmed) return;
        if (this.p1SkinIndex === this.p2SkinIndex && this.p2Confirmed) {
            playSfx(this, 'wall_bounce');
            this.cameras.main.shake(120, 0.005);
            return;
        }
        playSfx(this, 'button_click');
        this.p1Confirmed = true;
        this.updateSimultaneousSelectUI();
        this.checkBothPlayersReady();
    }

    private unconfirmP1Select(): void {
        if (!this.p1Confirmed) return;
        playSfx(this, 'button_hover');
        this.p1Confirmed = false;
        this.updateSimultaneousSelectUI();
    }

    private confirmP2Select(): void {
        if (this.p2Confirmed) return;
        if (this.p1SkinIndex === this.p2SkinIndex && this.p1Confirmed) {
            playSfx(this, 'wall_bounce');
            this.cameras.main.shake(120, 0.005);
            return;
        }
        playSfx(this, 'button_click');
        this.p2Confirmed = true;
        this.updateSimultaneousSelectUI();
        this.checkBothPlayersReady();
    }

    private unconfirmP2Select(): void {
        if (!this.p2Confirmed) return;
        playSfx(this, 'button_hover');
        this.p2Confirmed = false;
        this.updateSimultaneousSelectUI();
    }

    private checkBothPlayersReady(): void {
        if (this.p1Confirmed && this.p2Confirmed) {
            if (this.p1SkinIndex === this.p2SkinIndex) {
                // Conflicto de elección idéntica
                playSfx(this, 'wall_bounce');
                this.cameras.main.shake(150, 0.008);
                this.p2Confirmed = false;
                this.updateSimultaneousSelectUI();
                return;
            }

            const skins: PaddleSkin[] = ['white', 'green', 'cyan'];
            const paddleSkinP1 = skins[this.p1SkinIndex];
            const paddleSkinP2 = skins[this.p2SkinIndex];

            this.time.delayedCall(300, () => {
                this.decoAuraLeft?.destroy();
                this.decoAuraRight?.destroy();
                this.startGame({
                    mode: 'local',
                    matchType: this.selectedMatchType,
                    paddleSkinP1,
                    paddleSkinP2
                });
            });
        }
    }

    private buildSettingsMenu(): void {
        const title = this.add.text(GAME_WIDTH / 2, 230, 'SETTINGS', {
            fontFamily: RETRO_FONT,
            fontSize: 13,
            color: '#c8ff00',
            letterSpacing: 3
        }).setOrigin(0.5);

        this.settingsContainer.add(title);

        const startY = 285;
        const spacingY = 44;

        this.settingsItems = [];

        for (let i = 0; i < 3; i++) {
            const text = this.add.text(GAME_WIDTH / 2, startY + i * spacingY, '', {
                fontFamily: RETRO_FONT,
                fontSize: 16,
                color: i === SETTINGS_BACK ? '#888888' : '#ffffff'
            }).setOrigin(0.5);

            this.settingsItems.push(text);
            this.settingsContainer.add(text);
        }

        const hint = this.add.text(GAME_WIDTH / 2, 450, 'LEFT / RIGHT: ADJUST   ESC: BACK', {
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
            const text = this.add.text(centerX, line.y, line.text, {
                fontFamily: RETRO_FONT,
                fontSize: line.size,
                color: line.color,
                letterSpacing: 1
            }).setOrigin(0.5);

            this.creditsContainer.add(text);
        });
    }

    private refreshSettingsLabels(): void {
        const settings = getAudioSettings();

        this.settingsItems[SETTINGS_MUSIC]?.setText(`MUSIC VOLUME  ${settings.musicVolume}%`);
        this.settingsItems[SETTINGS_SFX]?.setText(`SFX VOLUME  ${settings.sfxVolume}%`);
        this.settingsItems[SETTINGS_BACK]?.setText('BACK');
    }

    private getCurrentList(): Phaser.GameObjects.Text[] {
        switch (this.menuState) {
            case 'difficulty':
                return this.difficultyItems;
            case 'matchType':
                return this.matchTypeItems;
            case 'paddleSelect':
                return [];
            case 'settings':
                return this.settingsItems;
            case 'credits':
                return [];
            default:
                return this.menuItems;
        }
    }

    private navigateMenu(direction: number): void {
        if (this.starting || this.menuState === 'credits') return;

        const currentList = this.getCurrentList();

        if (currentList.length === 0) return;

        playSfx(this, 'button_hover');

        this.selectedIndex = (this.selectedIndex + direction + currentList.length) % currentList.length;
        this.updateCursor();
    }

    private adjustSetting(direction: number): void {
        if (this.starting || this.menuState !== 'settings') return;

        const settings = getAudioSettings();

        if (this.selectedIndex === SETTINGS_MUSIC) {
            setMusicVolume(settings.musicVolume + direction * VOLUME_STEP);
            playSfx(this, 'button_hover');
            this.refreshSettingsLabels();
            this.updateCursor();
        }
        else if (this.selectedIndex === SETTINGS_SFX) {
            setSfxVolume(settings.sfxVolume + direction * VOLUME_STEP);
            playSfx(this, 'button_hover');
            this.refreshSettingsLabels();
            this.updateCursor();
        }
    }

    private handleSelect(): void {
        if (this.starting) return;

        switch (this.menuState) {
            case 'main':
                this.selectMenuItem(this.selectedIndex);
                break;
            case 'difficulty':
                this.selectDifficultyItem(this.selectedIndex);
                break;
            case 'matchType':
                this.selectMatchTypeItem(this.selectedIndex);
                break;
            case 'paddleSelect':
                // En modo simultáneo, P1 confirma con D/SPACE y P2 confirma con ENTER/RIGHT
                // Si se activa click/selección general en paddleSelect, intentamos confirmar el que falte
                if (!this.p1Confirmed) this.confirmP1Select();
                else if (!this.p2Confirmed) this.confirmP2Select();
                break;
            case 'settings':
                this.selectSettingsItem(this.selectedIndex);
                break;
            case 'credits':
                playSfx(this, 'button_click');
                this.switchToMainMenu();
                break;
        }
    }

    private updateCursor(): void {
        if (this.menuState === 'credits' || this.menuState === 'paddleSelect') {
            this.cursorArrow.setVisible(false);
            return;
        }

        const currentItem = this.getCurrentList()[this.selectedIndex];

        if (currentItem) {
            // Posicionar la flecha centrada a la izquierda del texto centrado
            const textHalfWidth = currentItem.width / 2;
            this.cursorArrow.setPosition(currentItem.x - textHalfWidth - 24, currentItem.y);
            this.cursorArrow.setVisible(true);
        }
        else {
            this.cursorArrow.setVisible(false);
        }

        if (this.menuState === 'matchType') {
            const hints = [
                '1 MINUTE TIMED MATCH - HIGHEST SCORE WINS',
                'FIRST PLAYER TO SCORE 3 POINTS WINS',
                'FIRST TO 6 POINTS (ADVANTAGE: WIN BY 2)',
                'RETURN TO MAIN MENU'
            ];
            this.matchTypeHintText?.setText(hints[this.selectedIndex] ?? '');
        }
    }

    private showMenu(state: MenuState): void {
        this.menuState = state;
        this.mainContainer.setVisible(state === 'main');
        this.difficultyContainer.setVisible(state === 'difficulty');
        this.matchTypeContainer.setVisible(state === 'matchType');
        this.paddleSelectContainer.setVisible(state === 'paddleSelect');
        this.settingsContainer.setVisible(state === 'settings');
        this.creditsContainer.setVisible(state === 'credits');

        // El título grande y el texto parpadeante solo tienen sentido en el menú principal
        this.titleText.setVisible(state !== 'credits');
        this.subtitleText.setVisible(state !== 'credits');
        this.blinkText.setVisible(state === 'main');

        if (state !== 'paddleSelect') {
            this.decoAuraLeft?.setSkin('white');
            this.decoAuraRight?.setSkin('white');
            hidePaddleSelectTouchControls();
            showNavigationControls();
        } else {
            this.updateSimultaneousSelectUI();
            showPaddleSelectTouchControls({
                onP1Navigate: (dir) => this.navigateP1Select(dir),
                onP1Confirm: () => {
                    if (this.p1Confirmed) this.unconfirmP1Select();
                    else this.confirmP1Select();
                },
                onP2Navigate: (dir) => this.navigateP2Select(dir),
                onP2Confirm: () => {
                    if (this.p2Confirmed) this.unconfirmP2Select();
                    else this.confirmP2Select();
                },
                onBack: () => {
                    playSfx(this, 'button_click');
                    if (this.p1Confirmed || this.p2Confirmed) {
                        this.p1Confirmed = false;
                        this.p2Confirmed = false;
                        this.updateSimultaneousSelectUI();
                    } else {
                        this.switchToMatchTypeMenu();
                    }
                }
            });
        }

        this.updateCursor();
    }

    private switchToDifficultyMenu(): void {
        this.selectedIndex = 1; // Selecciona 'MEDIUM' por defecto
        this.showMenu('difficulty');
    }

    private switchToMatchTypeMenu(): void {
        this.selectedIndex = 0;
        this.showMenu('matchType');
    }

    private switchToPaddleSelectMenu(): void {
        this.p1Confirmed = false;
        this.p2Confirmed = false;
        this.showMenu('paddleSelect');
    }

    private switchToSettingsMenu(): void {
        this.selectedIndex = 0;
        this.refreshSettingsLabels();
        this.showMenu('settings');
    }

    private switchToCreditsMenu(): void {
        this.showMenu('credits');
    }

    private switchToMainMenu(): void {
        this.selectedIndex = 0;
        this.showMenu('main');
    }

    private selectMenuItem(index: number): void {
        if (this.starting) return;

        playSfx(this, 'button_click');

        switch (index) {
            case 0: // 1 PLAYER
                this.switchToDifficultyMenu();
                break;
            case 1: // 2 PLAYERS
                this.switchToMatchTypeMenu();
                break;
            case 2: // SETTINGS
                this.switchToSettingsMenu();
                break;
            case 3: // CREDITS
                this.switchToCreditsMenu();
                break;
        }
    }

    private selectMatchTypeItem(index: number): void {
        if (this.starting) return;

        playSfx(this, 'button_click');

        if (index === 3) // 'BACK'
        {
            this.switchToMainMenu();
            return;
        }

        const matchTypes: MatchType[] = ['classic', 'best_of_3', 'tennis'];
        this.selectedMatchType = matchTypes[index];
        this.switchToPaddleSelectMenu();
    }

    private selectDifficultyItem(index: number): void {
        if (this.starting) return;

        playSfx(this, 'button_click');

        if (index === DIFFICULTIES.length) // 'BACK'
        {
            this.switchToMainMenu();
            return;
        }

        const chosenDifficulty = DIFFICULTIES[index];
        this.startGame({ mode: 'cpu', difficulty: chosenDifficulty });
    }

    private selectSettingsItem(index: number): void {
        if (this.starting) return;

        if (index === SETTINGS_BACK) {
            playSfx(this, 'button_click');
            this.switchToMainMenu();
        }
    }

    update(_time: number, delta: number): void {
        this.animateDecoBall(delta);
        this.decoAuraLeft?.update(this.decoPaddleLeft, true, false, delta);
        this.decoAuraRight?.update(this.decoPaddleRight, true, false, delta);

        if (this.menuState !== 'main') {
            return;
        }

        this.blinkTimer += delta;
        if (this.blinkTimer > 600) {
            this.blinkTimer = 0;
            this.blinkText.setVisible(!this.blinkText.visible);
        }
    }

    private drawCrtBackground(): void {
        const g = this.add.graphics();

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

    private drawCrtScanlines(): void {
        const overlay = this.add.graphics();
        overlay.setDepth(100);
        overlay.setAlpha(0.06);

        for (let y = 0; y < GAME_HEIGHT; y += 3) {
            overlay.fillStyle(0x000000, 1);
            overlay.fillRect(0, y, GAME_WIDTH, 1);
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
        this.decoBall.x += this.decoBallVx * dt;
        this.decoBall.y += this.decoBallVy * dt;

        // Rebotes limpios en paletas
        if (this.decoBall.x >= maxX) {
            this.decoBall.x = maxX;
            this.decoBallVx = -Math.abs(this.decoBallVx);
        } else if (this.decoBall.x <= minX) {
            this.decoBall.x = minX;
            this.decoBallVx = Math.abs(this.decoBallVx);
        }

        // Rebotes en bordes superior e inferior
        if (this.decoBall.y >= maxY) {
            this.decoBall.y = maxY;
            this.decoBallVy = -Math.abs(this.decoBallVy);
        } else if (this.decoBall.y <= minY) {
            this.decoBall.y = minY;
            this.decoBallVy = Math.abs(this.decoBallVy);
        }

        // Las paletas decorativas siguen suavemente a la pelota para interceptarla
        const paddleMinY = 110 / 2 + 20; // 75
        const paddleMaxY = GAME_HEIGHT - 110 / 2 - 20; // 525
        const targetY = PhaserMath.Clamp(this.decoBall.y, paddleMinY, paddleMaxY);

        if (this.decoBallVx > 0) {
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
        this.decoBallTrail.update(this.decoBall.x, this.decoBall.y, true);
    }

    private startGame(settings: GameSettings): void {
        if (this.starting) {
            return;
        }

        this.starting = true;
        this.decoAuraLeft?.destroy();
        this.decoAuraRight?.destroy();
        this.decoBallTrail?.destroy();
        hideNavigationControls();
        hidePaddleSelectTouchControls();
        this.cameras.main.fadeOut(180, 0, 0, 0);

        this.time.delayedCall(190, () => {
            this.scene.start('Game', settings);
        });
    }
}
