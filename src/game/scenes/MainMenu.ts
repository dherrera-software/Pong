import { Scene } from 'phaser';
import { playMusic, playSfx } from '../audio/sound';
import type { GameSettings } from '../types';
import { bindFullscreenKey } from '../ui/neon';
import {
    hideNavigationControls,
    showNavigationControls,
    hidePaddleSelectTouchControls,
    showPaddleSelectTouchControls
} from '../ui/touch-controls';
import { MenuDecorations } from './mainMenu/MenuDecorations';
import { MenuView } from './mainMenu/MenuView';
import { NavigationController } from './mainMenu/NavigationController';
import { PaddleSelectController } from './mainMenu/PaddleSelectController';
import { PaddleSelectView } from './mainMenu/PaddleSelectView';
import type { MenuStateStore } from './mainMenu/menuState';

export class MainMenu extends Scene {
    /** Estado persistente declarado a nivel de instancia, como en el original. */
    private store: MenuStateStore = {
        menuState: 'main',
        selectedIndex: 0,
        starting: false,
        selectedMatchType: 'classic',
        pendingMode: 'cpu',
        selectedDifficulty: 'medium',
        p1SkinIndex: 1, // Default: VERDE
        p2SkinIndex: 2, // Default: CELESTE
        p1Confirmed: false,
        p2Confirmed: false,
        decoBallVx: 220,
        decoBallVy: 160,
        blinkTimer: 0
    };

    private decorations!: MenuDecorations;
    private view!: MenuView;
    private paddle!: PaddleSelectController;
    private navigation!: NavigationController;

    constructor() {
        super('MainMenu');
    }

    create(): void {
        this.store.starting = false;
        this.store.menuState = 'main';
        this.store.selectedIndex = 0;
        this.cameras.main.setBackgroundColor(0x000000);
        this.cameras.main.fadeIn(220, 0, 0, 0);
        playMusic(this, 'menu_theme');

        // --- CRT rounded vignette background ---
        this.decorations = new MenuDecorations(this, this.store);
        this.decorations.drawBackground();

        // --- Título, contenedores, cursores y items de menú ---
        this.view = new MenuView(this, {
            onItemHover: (index) => this.navigation.handleItemHover(index),
            onItemClick: (index) => this.navigation.handleItemClick(index)
        });

        let paddle!: PaddleSelectController;
        const paddleView = new PaddleSelectView(this, this.view.paddleSelectContainer, {
            onP1OptionClick: (index) => paddle.selectP1Option(index),
            onP2OptionClick: (index) => paddle.selectP2Option(index),
            onBackClick: () => this.handleBack(true)
        });
        paddle = new PaddleSelectController(
            this,
            this.store,
            paddleView,
            this.decorations,
            () => this.navigation.switchToMatchTypeMenu(),
            (settings) => this.startGame(settings)
        );
        this.paddle = paddle;

        this.navigation = new NavigationController(this, this.store, this.view, this.paddle, this.decorations, {
            showPaddleSelectControls: () => this.showPaddleSelectControls(),
            startGame: (settings) => this.startGame(settings)
        });

        this.navigation.updateCursor();

        // --- Decorative paddles, aura y pelota con rastro ---
        this.decorations.createActors();

        // --- Bottom text: "PRESS ENTER TO START" with blink + copyright ---
        this.view.createFooter();
        this.decorations.setBlinkText(this.view.blinkText);

        // --- CRT scanline overlay ---
        this.decorations.drawScanlines();

        // --- Keyboard controls (navegación por teclado) ---
        bindFullscreenKey(this);
        this.bindKeyboard();

        // --- Controles de navegación táctil para móvil y tablet ---
        this.setupTouchNavigation();
        this.events.once('shutdown', () => {
            hideNavigationControls();
            hidePaddleSelectTouchControls();
            this.decorations.destroyAuras();
            this.decorations.destroyTrail();
        });
    }

    private setupTouchNavigation(): void {
        showNavigationControls({
            onNavigate: (direction) => {
                if (direction === 'up') this.navigation.navigateMenu(-1);
                else if (direction === 'down') this.navigation.navigateMenu(1);
                else if (direction === 'left') this.navigation.adjustSetting(-1);
                else if (direction === 'right') this.navigation.adjustSetting(1);
            },
            onSelect: () => this.navigation.handleSelect(),
            onBack: () => this.handleBack(true)
        });
    }

    /** Callbacks táctiles de la pantalla de selección simultánea. */
    private showPaddleSelectControls(): void {
        showPaddleSelectTouchControls({
            onP1Navigate: (dx, dy) => this.paddle.navigateP1(dx, dy),
            onP1Confirm: () => {
                if (this.store.p1Confirmed) this.paddle.unconfirmP1();
                else this.paddle.confirmP1();
            },
            onP2Navigate: (dx, dy) => this.paddle.navigateP2(dx, dy),
            onP2Confirm: () => {
                if (this.store.p2Confirmed) this.paddle.unconfirmP2();
                else this.paddle.confirmP2();
            },
            onBack: () => this.handleBack(true)
        });
    }

    /** `withClick` distingue ESC (sin sonido) del botón táctil back (con sonido). */
    private handleBack(withClick: boolean): void {
        if (this.store.menuState === 'paddleSelect') {
            if (withClick) playSfx(this, 'button_click');
            this.paddle.handleBack();
        } else if (this.store.menuState !== 'main') {
            if (withClick) playSfx(this, 'button_click');
            this.navigation.goBack();
        }
    }

    private bindKeyboard(): void {
        // P1: WASD navega en selección de paleta / menú. SPACE confirma.
        this.input.keyboard?.on('keydown-W', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP1(0, -1);
            } else {
                this.navigation.navigateMenu(-1);
            }
        });
        this.input.keyboard?.on('keydown-S', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP1(0, 1);
            } else {
                this.navigation.navigateMenu(1);
            }
        });
        this.input.keyboard?.on('keydown-D', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP1(1, 0);
            } else {
                this.navigation.adjustSetting(1);
            }
        });
        this.input.keyboard?.on('keydown-A', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP1(-1, 0);
            } else {
                this.navigation.adjustSetting(-1);
            }
        });

        // P2: Flechas navegan en selección de paleta. ENTER confirma.
        this.input.keyboard?.on('keydown-UP', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP2(0, -1);
            } else {
                this.navigation.navigateMenu(-1);
            }
        });
        this.input.keyboard?.on('keydown-DOWN', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP2(0, 1);
            } else {
                this.navigation.navigateMenu(1);
            }
        });
        this.input.keyboard?.on('keydown-LEFT', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP2(-1, 0);
            } else {
                this.navigation.adjustSetting(-1);
            }
        });
        this.input.keyboard?.on('keydown-RIGHT', () => {
            if (this.store.menuState === 'paddleSelect') {
                this.paddle.navigateP2(1, 0);
            } else {
                this.navigation.adjustSetting(1);
            }
        });

        this.input.keyboard?.on('keydown-ENTER', () => {
            if (this.store.menuState === 'paddleSelect') {
                if (this.store.p2Confirmed) this.paddle.unconfirmP2();
                else this.paddle.confirmP2();
            } else {
                this.navigation.handleSelect();
            }
        });

        this.input.keyboard?.on('keydown-SPACE', () => {
            if (this.store.menuState === 'paddleSelect') {
                if (this.store.p1Confirmed) this.paddle.unconfirmP1();
                else this.paddle.confirmP1();
            } else {
                this.navigation.handleSelect();
            }
        });

        this.input.keyboard?.on('keydown-ESC', () => {
            this.handleBack(false);
        });
    }

    update(_time: number, delta: number): void {
        this.decorations.update(delta, this.store.menuState);
    }

    private startGame(settings: GameSettings): void {
        if (this.store.starting) {
            return;
        }

        this.store.starting = true;
        this.decorations.destroyAuras();
        this.decorations.destroyTrail();
        hideNavigationControls();
        hidePaddleSelectTouchControls();
        this.cameras.main.fadeOut(180, 0, 0, 0);

        this.time.delayedCall(190, () => {
            this.scene.start('Game', settings);
        });
    }
}
