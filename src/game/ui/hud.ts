import { RETRO_FONT } from '../config/gameplay';
import type { GameMode, MatchType } from '../types';

export interface HudElements
{
    scoreP1: Phaser.GameObjects.Text;
    scoreP2: Phaser.GameObjects.Text;
    timer: Phaser.GameObjects.Text;
    status: Phaser.GameObjects.Text;
}

export interface HudLabels
{
    p1?: string;
    p2?: string;
}

export function createHud (
    scene: Phaser.Scene,
    mode: GameMode,
    difficulty: string,
    matchType: MatchType = 'classic',
    labels?: HudLabels
): HudElements
{
    const scoreP1Text = scene.add.text(170, 55, '0', {
        fontFamily: RETRO_FONT,
        fontSize: 48,
        color: '#ffffff'
    }).setOrigin(0.5);

    const scoreP2Text = scene.add.text(630, 55, '0', {
        fontFamily: RETRO_FONT,
        fontSize: 48,
        color: '#ffffff'
    }).setOrigin(0.5);

    const p1Label = labels?.p1?.trim() || 'P1';
    const p2Label = labels?.p2?.trim() || (mode === 'cpu' ? 'CPU' : 'P2');

    scene.add.text(170, 96, p1Label, {
        fontFamily: RETRO_FONT,
        fontSize: p1Label.length > 8 ? 8 : 10,
        color: '#888888'
    }).setOrigin(0.5);

    scene.add.text(630, 96, p2Label, {
        fontFamily: RETRO_FONT,
        fontSize: p2Label.length > 8 ? 8 : 10,
        color: '#888888'
    }).setOrigin(0.5);

    const initialTimerLabel = matchType === 'classic' ? '1:00' : '0:00';

    const timerText = scene.add.text(400, 42, initialTimerLabel, {
        fontFamily: RETRO_FONT,
        fontSize: 20,
        color: '#ffffff'
    }).setOrigin(0.5);

    const prefix = mode === 'online' ? 'ONLINE' : (mode === 'cpu' ? `VS CPU  ${difficulty.toUpperCase()}` : 'VS LOCAL');
    let initialStatus = prefix;
    if (mode !== 'cpu') {
        if (matchType === 'best_of_3') {
            initialStatus = `${prefix}  FIRST TO 3`;
        } else if (matchType === 'tennis') {
            initialStatus = `${prefix}  TENNIS`;
        }
    }

    const statusText = scene.add.text(400, 122, initialStatus, {
        fontFamily: RETRO_FONT,
        fontSize: 10,
        color: '#888888'
    }).setOrigin(0.5);

    scene.add.text(400, 584, 'F: FULLSCREEN   P: PAUSE', {
        fontFamily: RETRO_FONT,
        fontSize: 8,
        color: '#555555'
    }).setOrigin(0.5).setAlpha(0.6);

    return { scoreP1: scoreP1Text, scoreP2: scoreP2Text, timer: timerText, status: statusText };
}
