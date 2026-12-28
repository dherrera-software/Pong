import { Scene } from 'phaser';
import { playMusic, playSfx } from '../audio/sound';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RETRO_FONT } from '../config/gameplay';
import { onlineClient, type ServerMessage } from '../online/client';
import type { GameSettings, MatchType, PaddleSkin } from '../types';
import { bindFullscreenKey } from '../ui/neon';
import {
    hideNavigationControls,
    showNavigationControls,
    hidePaddleSelectTouchControls,
    showPaddleSelectTouchControls
} from '../ui/touch-controls';
import { OnlineOverlayController } from '../online/online-ui';
import { MenuDecorations } from './mainMenu/MenuDecorations';
import { MenuView } from './mainMenu/MenuView';
import { NavigationController } from './mainMenu/NavigationController';
import { PaddleSelectController } from './mainMenu/PaddleSelectController';
import { PaddleSelectView } from './mainMenu/PaddleSelectView';
import type { MenuStateStore } from './mainMenu/menuState';

export interface MainMenuInitData {
    openOnlineLobby?: boolean;
    resumeOnlinePaddleSelect?: boolean;
}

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
    private onlineOverlay!: OnlineOverlayController;
    private unsubscribeOnlineMsg: (() => void) | null = null;
    private unsubscribeOnlineState: (() => void) | null = null;
    private initData: MainMenuInitData = {};
    private onlineDisconnectNotice?: Phaser.GameObjects.Text;

    constructor() {
        super('MainMenu');
    }

    init(data: MainMenuInitData = {}): void {
        this.initData = data ?? {};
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
            openOnlineLobby: () => this.openOnlineLobby(),
            startGame: (settings) => this.startGame(settings)
        });

        this.onlineOverlay = new OnlineOverlayController(this, {
            onClose: () => {
                this.onlineOverlay.hide();
                this.paddle.setOnlineMode(null);
                this.navigation.switchToMainMenu();
            },
            onEnterPaddleSelect: () => this.enterOnlinePaddleSelect(),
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
        this.bindOnlineListeners();

        if (this.initData.resumeOnlinePaddleSelect && onlineClient.getState().room?.phase === 'paddle_select') {
            this.enterOnlinePaddleSelect();
        } else if (this.initData.openOnlineLobby) {
            this.openOnlineLobby();
        }

        this.events.once('shutdown', () => {
            this.unsubscribeOnlineMsg?.();
            this.unsubscribeOnlineMsg = null;
            this.unsubscribeOnlineState?.();
            this.unsubscribeOnlineState = null;
            this.onlineOverlay?.destroy();
            this.onlineDisconnectNotice?.destroy();
            hideNavigationControls();
            hidePaddleSelectTouchControls();
            this.decorations.destroyAuras();
            this.decorations.destroyTrail();
        });
    }

    private openOnlineLobby(): void {
        this.paddle.setOnlineMode(null);
        this.navigation.showMenu('online');
        this.onlineOverlay.show();
    }

    private enterOnlinePaddleSelect(): void {
        const st = onlineClient.getState();
        if (!st.room || !st.role) {
            this.openOnlineLobby();
            return;
        }
        this.onlineOverlay.hide();
        this.store.selectedMatchType = st.room.matchType as MatchType;
        this.paddle.setOnlineMode(st.role, {
            onCursorChange: (skinIndex) => onlineClient.setPaddleCursor(skinIndex),
            onReadyChange: (ready) => onlineClient.setPaddleReady(ready),
            onBack: () => {
                onlineClient.leaveRoom();
                this.openOnlineLobby();
            },
        });
        this.navigation.showMenu('paddleSelect');
        this.paddle.syncOnlineState(
            st.room.p1SkinIndex,
            st.room.p2SkinIndex,
            st.room.p1Ready,
            st.room.p2Ready
        );
    }

    private bindOnlineListeners(): void {
        this.unsubscribeOnlineState = onlineClient.subscribe((st) => {
            if (this.store.menuState !== 'paddleSelect' || !this.paddle.getOnlineRole()) return;
            if (!st.room || st.room.phase === 'waiting' || st.room.phase === 'pending_approval') {
                this.openOnlineLobby();
                return;
            }
            if (st.room.phase === 'paddle_select') {
                this.paddle.syncOnlineState(
                    st.room.p1SkinIndex,
                    st.room.p2SkinIndex,
                    st.room.p1Ready,
                    st.room.p2Ready
                );
            }
        });

        this.unsubscribeOnlineMsg = onlineClient.onMessage((msg: ServerMessage) => {
            if (msg.type === 'match_start') {
                this.onlineOverlay.hide();
                this.startOnlineGame(msg.settings as GameSettings & { onlineRole: 'host' | 'guest' });
            } else if (msg.type === 'peer_disconnected' || msg.type === 'room_closed') {
                if (this.store.menuState === 'paddleSelect' && this.paddle.getOnlineRole()) {
                    this.openOnlineLobby();
                }
            }
        });
    }

    private startOnlineGame(settings: GameSettings & { onlineRole: 'host' | 'guest' }): void {
        if (this.store.starting) return;
        this.store.starting = true;
        this.decorations.destroyAuras();
        this.decorations.destroyTrail();
        hideNavigationControls();
        hidePaddleSelectTouchControls();
        // Ambos jugadores (P1 host y P2 guest) usan la misma escena cliente simétrica
        // alimentada por la simulación autoritativa del servidor.
        const targetScene = 'OnlineGuestGame';
        const launch = () => {
            this.scene.start(targetScene, {
                ...settings,
                paddleSkinP1: settings.paddleSkinP1 as PaddleSkin,
                paddleSkinP2: settings.paddleSkinP2 as PaddleSkin,
            });
        };

        if (document.hidden) {
            launch();
            return;
        }

        this.cameras.main.fadeOut(180, 0, 0, 0);
        this.time.delayedCall(190, launch);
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
        const onlineRole = this.paddle.getOnlineRole();
        const moveLocal = (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
            if (onlineRole === 'host') this.paddle.navigateP1(dx, dy);
            else if (onlineRole === 'guest') this.paddle.navigateP2(dx, dy);
        };
        const confirmLocal = () => {
            if (onlineRole === 'host') {
                if (this.store.p1Confirmed) this.paddle.unconfirmP1();
                else this.paddle.confirmP1();
            } else if (onlineRole === 'guest') {
                if (this.store.p2Confirmed) this.paddle.unconfirmP2();
                else this.paddle.confirmP2();
            }
        };

        showPaddleSelectTouchControls({
            onP1Navigate: (dx, dy) => (onlineRole ? moveLocal(dx, dy) : this.paddle.navigateP1(dx, dy)),
            onP1Confirm: () => {
                if (onlineRole) { confirmLocal(); return; }
                if (this.store.p1Confirmed) this.paddle.unconfirmP1();
                else this.paddle.confirmP1();
            },
            onP2Navigate: (dx, dy) => (onlineRole ? moveLocal(dx, dy) : this.paddle.navigateP2(dx, dy)),
            onP2Confirm: () => {
                if (onlineRole) { confirmLocal(); return; }
                if (this.store.p2Confirmed) this.paddle.unconfirmP2();
                else this.paddle.confirmP2();
            },
            onBack: () => this.handleBack(true)
        });
    }

    /** `withClick` distingue ESC (sin sonido) del botón táctil back (con sonido). */
    private handleBack(withClick: boolean): void {
        if (this.store.menuState === 'online') {
            if (withClick) playSfx(this, 'button_click');
            const st = onlineClient.getState();
            if (st.pendingJoin) onlineClient.cancelJoin();
            else if (st.room) onlineClient.leaveRoom();
            else {
                this.onlineOverlay.hide();
                this.navigation.switchToMainMenu();
            }
            return;
        }
        if (this.store.menuState === 'paddleSelect') {
            if (withClick) playSfx(this, 'button_click');
            this.paddle.handleBack();
        } else if (this.store.menuState !== 'main') {
            if (withClick) playSfx(this, 'button_click');
            this.navigation.goBack();
        }
    }

    private isInputFocused(): boolean {
        const tag = document.activeElement?.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA';
    }

    private bindKeyboard(): void {
        const onlineRole = () => this.paddle.getOnlineRole();

        const handleDir = (player: 1 | 2, dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
            if (this.store.menuState === 'online') return;
            if (this.store.menuState === 'paddleSelect') {
                const role = onlineRole();
                if (role === 'host') this.paddle.navigateP1(dx, dy);
                else if (role === 'guest') this.paddle.navigateP2(dx, dy);
                else if (player === 1) this.paddle.navigateP1(dx, dy);
                else this.paddle.navigateP2(dx, dy);
                return;
            }
            if (dy !== 0) this.navigation.navigateMenu(dy);
            else if (dx !== 0) this.navigation.adjustSetting(dx);
        };

        this.input.keyboard?.on('keydown-W', () => handleDir(1, 0, -1));
        this.input.keyboard?.on('keydown-S', () => handleDir(1, 0, 1));
        this.input.keyboard?.on('keydown-D', () => handleDir(1, 1, 0));
        this.input.keyboard?.on('keydown-A', () => handleDir(1, -1, 0));
        this.input.keyboard?.on('keydown-UP', () => handleDir(2, 0, -1));
        this.input.keyboard?.on('keydown-DOWN', () => handleDir(2, 0, 1));
        this.input.keyboard?.on('keydown-LEFT', () => handleDir(2, -1, 0));
        this.input.keyboard?.on('keydown-RIGHT', () => handleDir(2, 1, 0));

        const handleConfirm = (player: 1 | 2) => {
            if (this.store.menuState === 'online') return;
            if (this.store.menuState === 'paddleSelect') {
                const role = onlineRole();
                const target: 1 | 2 = role === 'host' ? 1 : (role === 'guest' ? 2 : player);
                if (target === 1) {
                    if (this.store.p1Confirmed) this.paddle.unconfirmP1();
                    else this.paddle.confirmP1();
                } else {
                    if (this.store.p2Confirmed) this.paddle.unconfirmP2();
                    else this.paddle.confirmP2();
                }
            } else {
                this.navigation.handleSelect();
            }
        };

        this.input.keyboard?.on('keydown-ENTER', () => handleConfirm(2));
        this.input.keyboard?.on('keydown-SPACE', () => handleConfirm(1));

        this.input.keyboard?.on('keydown-ESC', () => {
            if (this.isInputFocused()) return;
            this.handleBack(false);
        });
    }

    update(_time: number, delta: number): void {
        if (this.store.menuState !== 'online') {
            this.decorations.update(delta, this.store.menuState);
        }
        void COLORS;
        void GAME_WIDTH;
        void GAME_HEIGHT;
        void RETRO_FONT;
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
