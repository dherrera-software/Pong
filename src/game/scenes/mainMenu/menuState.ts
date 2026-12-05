import type { Difficulty, GameMode, MatchType, PaddleSkin } from '../../types';

export type MenuState = 'main' | 'difficulty' | 'matchType' | 'paddleSelect' | 'settings' | 'credits';

export const MATCH_TYPES: MatchType[] = ['classic', 'best_of_3', 'tennis'];

/** Orden de las paletas en la pantalla de selección. */
export const PADDLE_SKINS: PaddleSkin[] = ['white', 'green', 'cyan', 'yellow', 'pink', 'purple', 'orange', 'red'];

export const PADDLE_SKIN_LABELS: Record<PaddleSkin, string> = {
    white: 'WHITE',
    green: 'GREEN',
    cyan: 'CYAN',
    yellow: 'YELLOW',
    pink: 'PINK',
    purple: 'PURPLE',
    orange: 'ORANGE',
    red: 'RED'
};

export const SETTINGS_MUSIC = 0;
export const SETTINGS_SFX = 1;
export const SETTINGS_BACK = 2;

/** Memoria persistente del menú: sobrevive a reinicios de la escena igual que los campos originales. */
export interface MenuStateStore {
    menuState: MenuState;
    selectedIndex: number;
    starting: boolean;
    selectedMatchType: MatchType;
    /** Modo pendiente mientras se navega por dificultad/modo de juego. */
    pendingMode: GameMode;
    selectedDifficulty: Difficulty;
    p1SkinIndex: number;
    p2SkinIndex: number;
    p1Confirmed: boolean;
    p2Confirmed: boolean;
    decoBallVx: number;
    decoBallVy: number;
    blinkTimer: number;
}
