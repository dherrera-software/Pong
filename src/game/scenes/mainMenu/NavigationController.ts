/** Navegación, selección y transiciones entre pantallas del menú. */
import { VOLUME_STEP } from '../../audio/settings';
import { getAudioSettings, playSfx, setMusicVolume, setSfxVolume } from '../../audio/sound';
import { DIFFICULTIES } from '../../config/gameplay';
import { hidePaddleSelectTouchControls, showNavigationControls } from '../../ui/touch-controls';
import type { GameSettings } from '../../types';
import { MATCH_TYPES, SETTINGS_BACK, SETTINGS_MUSIC, SETTINGS_SFX, type MenuState, type MenuStateStore } from './menuState';
import type { MenuDecorations } from './MenuDecorations';
import type { MenuView } from './MenuView';
import type { PaddleSelectController } from './PaddleSelectController';

export interface NavigationHost {
    showPaddleSelectControls(): void;
    startGame(settings: GameSettings): void;
}

export class NavigationController {
    constructor(
        private scene: Phaser.Scene,
        private store: MenuStateStore,
        private view: MenuView,
        private paddle: PaddleSelectController,
        private decorations: MenuDecorations,
        private host: NavigationHost
    ) {}

    /** Hover del ratón en los items de menú (solo dispositivos no táctiles). */
    handleItemHover(index: number): void {
        if (this.store.selectedIndex !== index) {
            playSfx(this.scene, 'button_hover');
            this.store.selectedIndex = index;
            this.updateCursor();
        }
    }

    handleItemClick(index: number): void {
        this.store.selectedIndex = index;
        this.updateCursor();
        this.handleSelect();
    }

    getCurrentList(): Phaser.GameObjects.Text[] {
        switch (this.store.menuState) {
            case 'difficulty':
                return this.view.difficultyItems;
            case 'matchType':
                return this.view.matchTypeItems;
            case 'paddleSelect':
                return [];
            case 'settings':
                return this.view.settingsItems;
            case 'credits':
                return [];
            default:
                return this.view.menuItems;
        }
    }

    navigateMenu(direction: number): void {
        if (this.store.starting || this.store.menuState === 'credits') return;

        const currentList = this.getCurrentList();

        if (currentList.length === 0) return;

        playSfx(this.scene, 'button_hover');

        this.store.selectedIndex = (this.store.selectedIndex + direction + currentList.length) % currentList.length;
        this.updateCursor();
    }

    adjustSetting(direction: number): void {
        if (this.store.starting || this.store.menuState !== 'settings') return;

        const settings = getAudioSettings();

        if (this.store.selectedIndex === SETTINGS_MUSIC) {
            setMusicVolume(settings.musicVolume + direction * VOLUME_STEP);
            playSfx(this.scene, 'button_hover');
            this.view.refreshSettingsLabels();
            this.updateCursor();
        }
        else if (this.store.selectedIndex === SETTINGS_SFX) {
            setSfxVolume(settings.sfxVolume + direction * VOLUME_STEP);
            playSfx(this.scene, 'button_hover');
            this.view.refreshSettingsLabels();
            this.updateCursor();
        }
    }

    handleSelect(): void {
        if (this.store.starting) return;

        switch (this.store.menuState) {
            case 'main':
                this.selectMenuItem(this.store.selectedIndex);
                break;
            case 'difficulty':
                this.selectDifficultyItem(this.store.selectedIndex);
                break;
            case 'matchType':
                this.selectMatchTypeItem(this.store.selectedIndex);
                break;
            case 'paddleSelect':
                // En modo simultáneo, P1 confirma con D/SPACE y P2 confirma con ENTER/RIGHT
                // Si se activa click/selección general en paddleSelect, intentamos confirmar el que falte
                if (!this.store.p1Confirmed) this.paddle.confirmP1();
                else if (!this.store.p2Confirmed) this.paddle.confirmP2();
                break;
            case 'settings':
                this.selectSettingsItem(this.store.selectedIndex);
                break;
            case 'credits':
                playSfx(this.scene, 'button_click');
                this.switchToMainMenu();
                break;
        }
    }

    updateCursor(): void {
        if (this.store.menuState === 'credits' || this.store.menuState === 'paddleSelect') {
            this.view.cursorArrow.setVisible(false);
            return;
        }

        const currentItem = this.getCurrentList()[this.store.selectedIndex];

        if (currentItem) {
            // Posicionar la flecha centrada a la izquierda del texto centrado
            const textHalfWidth = currentItem.width / 2;
            this.view.cursorArrow.setPosition(currentItem.x - textHalfWidth - 24, currentItem.y);
            this.view.cursorArrow.setVisible(true);
        }
        else {
            this.view.cursorArrow.setVisible(false);
        }

        if (this.store.menuState === 'matchType') {
            const hints = [
                '1 MINUTE TIMED MATCH - HIGHEST SCORE WINS',
                'FIRST PLAYER TO SCORE 3 POINTS WINS',
                'FIRST TO 6 POINTS (ADVANTAGE: WIN BY 2)',
                'RETURN TO MAIN MENU'
            ];
            this.view.matchTypeHintText?.setText(hints[this.store.selectedIndex] ?? '');
        }
    }

    showMenu(state: MenuState): void {
        this.store.menuState = state;
        this.view.mainContainer.setVisible(state === 'main');
        this.view.difficultyContainer.setVisible(state === 'difficulty');
        this.view.matchTypeContainer.setVisible(state === 'matchType');
        this.view.paddleSelectContainer.setVisible(state === 'paddleSelect');
        this.view.settingsContainer.setVisible(state === 'settings');
        this.view.creditsContainer.setVisible(state === 'credits');

        // El título grande y el texto parpadeante solo tienen sentido en el menú principal
        this.view.titleText.setVisible(state !== 'credits');
        this.view.subtitleText.setVisible(state !== 'credits');
        this.view.blinkText.setVisible(state === 'main');

        if (state !== 'paddleSelect') {
            this.decorations.setAuraSkins('white', 'white');
            hidePaddleSelectTouchControls();
            showNavigationControls();
        } else {
            this.paddle.updateUI();
            this.host.showPaddleSelectControls();
        }

        this.updateCursor();
    }

    switchToDifficultyMenu(): void {
        this.store.selectedIndex = 1; // Selecciona 'MEDIUM' por defecto
        this.showMenu('difficulty');
    }

    switchToMatchTypeMenu(): void {
        this.store.selectedIndex = 0;
        this.showMenu('matchType');
    }

    switchToPaddleSelectMenu(): void {
        this.paddle.reset();
        this.showMenu('paddleSelect');
    }

    switchToSettingsMenu(): void {
        this.store.selectedIndex = 0;
        this.view.refreshSettingsLabels();
        this.showMenu('settings');
    }

    switchToCreditsMenu(): void {
        this.showMenu('credits');
    }

    switchToMainMenu(): void {
        this.store.selectedIndex = 0;
        this.showMenu('main');
    }

    private selectMenuItem(index: number): void {
        if (this.store.starting) return;

        playSfx(this.scene, 'button_click');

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
        if (this.store.starting) return;

        playSfx(this.scene, 'button_click');

        if (index === 3) // 'BACK'
        {
            this.switchToMainMenu();
            return;
        }

        this.store.selectedMatchType = MATCH_TYPES[index];
        this.switchToPaddleSelectMenu();
    }

    private selectDifficultyItem(index: number): void {
        if (this.store.starting) return;

        playSfx(this.scene, 'button_click');

        if (index === DIFFICULTIES.length) // 'BACK'
        {
            this.switchToMainMenu();
            return;
        }

        const chosenDifficulty = DIFFICULTIES[index];
        this.host.startGame({ mode: 'cpu', difficulty: chosenDifficulty });
    }

    private selectSettingsItem(index: number): void {
        if (this.store.starting) return;

        if (index === SETTINGS_BACK) {
            playSfx(this.scene, 'button_click');
            this.switchToMainMenu();
        }
    }
}
