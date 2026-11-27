import type { MatchType } from '../../types';

export type MenuState = 'main' | 'difficulty' | 'matchType' | 'paddleSelect' | 'settings' | 'credits';

export const MATCH_TYPES: MatchType[] = ['classic', 'best_of_3', 'tennis'];

export const SETTINGS_MUSIC = 0;
export const SETTINGS_SFX = 1;
export const SETTINGS_BACK = 2;

/** Memoria persistente del menú: sobrevive a reinicios de la escena igual que los campos originales. */
export interface MenuStateStore {
    menuState: MenuState;
    selectedIndex: number;
    starting: boolean;
    selectedMatchType: MatchType;
    p1SkinIndex: number;
    p2SkinIndex: number;
    p1Confirmed: boolean;
    p2Confirmed: boolean;
    decoBallVx: number;
    decoBallVy: number;
    blinkTimer: number;
}
