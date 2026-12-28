import { Scene } from 'phaser';
import { playMusic, playSfx } from '../audio/sound';
import { AI_CONFIG, COLORS, DIFFICULTIES, RETRO_FONT } from '../config/gameplay';
import { onlineClient, type ServerMessage } from '../online/client';
import type { Difficulty, GameMode, GameResult, GameSettings, MatchType, PaddleSkin } from '../types';
import { bindFullscreenKey, colorToHex, drawNeonGrid } from '../ui/neon';
import { hideNavigationControls, showNavigationControls, isTouchDevice } from '../ui/touch-controls';

interface GameOverMenuItem
{
    box: Phaser.GameObjects.Rectangle;
    label: Phaser.GameObjects.Text;
    arrow: Phaser.GameObjects.Text;
    baseColor: string;
    action: () => void;
}

export class GameOver extends Scene
{
    private mode: GameMode = 'local';
    private matchType: MatchType = 'classic';
    private paddleSkinP1: PaddleSkin = 'white';
    private paddleSkinP2: PaddleSkin = 'cyan';
    private difficulty: Difficulty = 'medium';
    private onlineRole: 'host' | 'guest' = 'host';
    private hostNickname = 'HOST';
    private guestNickname = 'GUEST';
    private player1Score = 0;
    private player2Score = 0;
    private winner: 1 | 2 = 1;
    private suddenDeath = false;
    private starting = false;
    private rivalDisconnected = false;
    private rematchVoted = false;
    private selectedIndex = 0;
    private menuItems: GameOverMenuItem[] = [];
    private statusText?: Phaser.GameObjects.Text;
    private unsubscribeMsg: (() => void) | null = null;
    private unsubscribeState: (() => void) | null = null;

    constructor ()
    {
        super('GameOver');
    }

    init (data: Partial<GameResult> = {}): void
    {
        this.mode = data.mode === 'cpu' ? 'cpu' : (data.mode === 'online' ? 'online' : 'local');
        this.matchType = data.matchType ?? 'classic';
        this.paddleSkinP1 = data.paddleSkinP1 ?? data.paddleSkin ?? 'white';
        this.paddleSkinP2 = data.paddleSkinP2 ?? (this.paddleSkinP1 === 'green' ? 'cyan' : 'green');
        this.difficulty = data.difficulty && DIFFICULTIES.includes(data.difficulty)
            ? data.difficulty
            : 'medium';
        this.onlineRole = data.onlineRole ?? 'host';
        this.hostNickname = data.hostNickname ?? 'P1';
        this.guestNickname = data.guestNickname ?? 'P2';
        this.player1Score = data.player1Score ?? 0;
        this.player2Score = data.player2Score ?? 0;
        this.winner = data.winner === 2 ? 2 : 1;
        this.suddenDeath = data.suddenDeath ?? false;
        this.starting = false;
        this.rivalDisconnected = false;
        this.rematchVoted = false;
        this.selectedIndex = 0;
        this.menuItems = [];
    }

    create (): void
    {
        this.cameras.main.setBackgroundColor(COLORS.background);
        this.cameras.main.fadeIn(220, 0, 0, 0);
        playMusic(this, 'menu_theme');

        drawNeonGrid(this);

        let modeLabel = 'MATCH COMPLETE';
        if (this.matchType === 'best_of_3') {
            modeLabel = 'BEST OF 3 - COMPLETE';
        } else if (this.matchType === 'tennis') {
            modeLabel = 'TENNIS MATCH - COMPLETE';
        }

        this.add.text(400, 76, modeLabel, {
            fontFamily: RETRO_FONT,
            fontSize: 12,
            color: colorToHex(COLORS.muted)
        }).setOrigin(0.5);

        const winnerLabel = this.mode === 'online'
            ? `${(this.winner === 1 ? this.hostNickname : this.guestNickname).toUpperCase()} WINS`
            : (this.winner === 1 ? 'PLAYER 1 WINS' : (this.mode === 'cpu' ? 'CPU WINS' : 'PLAYER 2 WINS'));

        this.add.text(400, 146, winnerLabel, {
            fontFamily: RETRO_FONT,
            fontSize: winnerLabel.length > 16 ? 22 : 30,
            color: '#ffffff',
        }).setOrigin(0.5);

        if (this.suddenDeath)
        {
            this.add.text(400, 194, 'SUDDEN DEATH', {
                fontFamily: RETRO_FONT,
                fontSize: 12,
                color: colorToHex(COLORS.suddenDeath)
            }).setOrigin(0.5);
        }

        this.add.text(330, 266, String(this.player1Score), {
            fontFamily: RETRO_FONT, fontSize: 64, color: '#ffffff'
        }).setOrigin(0.5);

        this.add.text(400, 260, ':', {
            fontFamily: RETRO_FONT, fontSize: 48, color: '#ffffff'
        }).setOrigin(0.5);

        this.add.text(470, 266, String(this.player2Score), {
            fontFamily: RETRO_FONT, fontSize: 64, color: '#ffffff'
        }).setOrigin(0.5);

        const p1Label = this.mode === 'online' ? this.hostNickname : 'P1';
        const p2Label = this.mode === 'online' ? this.guestNickname : (this.mode === 'cpu' ? 'CPU' : 'P2');

        this.add.text(330, 318, p1Label, {
            fontFamily: RETRO_FONT, fontSize: p1Label.length > 8 ? 8 : 10, color: colorToHex(COLORS.muted)
        }).setOrigin(0.5);

        this.add.text(470, 318, p2Label, {
            fontFamily: RETRO_FONT, fontSize: p2Label.length > 8 ? 8 : 10, color: colorToHex(COLORS.muted)
        }).setOrigin(0.5);

        const subLabel = this.mode === 'online'
            ? 'ONLINE MATCH'
            : (this.mode === 'cpu' ? `VS CPU  ${AI_CONFIG[this.difficulty].label}` : 'VS LOCAL');

        this.statusText = this.add.text(400, 356, subLabel, {
            fontFamily: RETRO_FONT, fontSize: 10, color: colorToHex(COLORS.muted)
        }).setOrigin(0.5);

        this.createActions();
        this.refreshSelection();
        this.bindKeys();

        if (this.mode === 'online')
        {
            this.bindOnlineEvents();
        }

        showNavigationControls({
            onNavigate: (dir) => {
                if (dir === 'up') this.navigate(-1);
                else if (dir === 'down') this.navigate(1);
            },
            onSelect: () => this.confirmSelection(),
            onBack: () => this.goToMenu()
        });

        this.events.once('shutdown', () => {
            this.unsubscribeMsg?.();
            this.unsubscribeMsg = null;
            this.unsubscribeState?.();
            this.unsubscribeState = null;
            hideNavigationControls();
        });

        this.add.text(400, 576, 'UP/DOWN OR W/S: SELECT   ENTER: CONFIRM   ESC: MENU   F: FULLSCREEN', {
            fontFamily: RETRO_FONT, fontSize: 8, color: colorToHex(COLORS.muted)
        }).setOrigin(0.5);
    }

    private bindOnlineEvents (): void
    {
        this.unsubscribeState = onlineClient.subscribe((st) => {
            if (!st.room || this.starting) return;
            if (st.room.phase === 'paddle_select')
            {
                this.transition(() => this.scene.start('MainMenu', { resumeOnlinePaddleSelect: true }));
                return;
            }
            if (st.room.phase === 'game_over')
            {
                const rivalReady = this.onlineRole === 'host' ? st.room.rematchP2 : st.room.rematchP1;
                if (this.rematchVoted)
                {
                    this.statusText?.setText('WAITING FOR RIVAL...');
                    this.statusText?.setColor('#ffe600');
                }
                else if (rivalReady)
                {
                    this.statusText?.setText('RIVAL WANTS A REMATCH!');
                    this.statusText?.setColor('#00ff88');
                }
            }
        });

        this.unsubscribeMsg = onlineClient.onMessage((msg: ServerMessage) => {
            if (this.starting) return;
            if (msg.type === 'match_start')
            {
                if (document.hidden)
                {
                    this.starting = true;
                    hideNavigationControls();
                    this.scene.start('OnlineGuestGame', msg.settings);
                }
                else
                {
                    this.transition(() => this.scene.start('OnlineGuestGame', msg.settings));
                }
            }
            else if (msg.type === 'peer_disconnected' || msg.type === 'room_closed')
            {
                this.rivalDisconnected = true;
                const nick = msg.type === 'peer_disconnected' ? msg.nickname : 'RIVAL';
                this.statusText?.setText(`${nick.toUpperCase()} DISCONNECTED`);
                this.statusText?.setColor('#ff99ac');
            }
        });
    }

    private createActions (): void
    {
        const definitions = this.mode === 'online'
            ? [
                { label: 'REMATCH', baseColor: '#ffffff', action: () => this.requestOnlineRematch() },
                { label: 'CHANGE PADDLES', baseColor: '#ffffff', action: () => this.requestChangePaddles() },
                { label: 'LEAVE ROOM', baseColor: '#ff99ac', action: () => this.goToMenu() }
            ]
            : [
                { label: 'REMATCH', baseColor: '#ffffff', action: () => this.startRematch() },
                { label: 'MAIN MENU', baseColor: '#ffffff', action: () => this.goToMenu() }
            ];

        const buttonWidth = 360;
        const buttonHeight = 46;
        const positions = this.mode === 'online' ? [404, 462, 520] : [446, 512];

        this.menuItems = definitions.map((definition, index) => {
            const box = this.add.rectangle(0, 0, buttonWidth, buttonHeight, 0x000000, 0);
            box.setStrokeStyle(1, 0xffffff, 0.3);

            if (!isTouchDevice()) {
                box.setInteractive({ useHandCursor: true });
                box.on('pointerover', () => {
                    if (this.selectedIndex !== index) {
                        playSfx(this, 'button_hover');
                        this.selectedIndex = index;
                        this.refreshSelection();
                    }
                });
                box.on('pointerdown', () => {
                    this.selectedIndex = index;
                    this.refreshSelection();
                    this.confirmSelection();
                });
            }

            const label = this.add.text(0, 0, definition.label, {
                fontFamily: RETRO_FONT, fontSize: 13, color: definition.baseColor
            }).setOrigin(0.5);

            const arrow = this.add.text(-buttonWidth / 2 - 24, 0, '\u25B6', {
                fontFamily: RETRO_FONT, fontSize: 16, color: '#c8ff00'
            }).setOrigin(0.5).setVisible(false);

            this.add.container(400, positions[index], [ box, label, arrow ]);

            return { box, label, arrow, baseColor: definition.baseColor, action: definition.action };
        });
    }

    private refreshSelection (): void
    {
        this.menuItems.forEach((item, index) => {
            const selected = index === this.selectedIndex;
            item.box.setStrokeStyle(selected ? 2 : 1, selected ? COLORS.accent : 0xffffff, selected ? 1 : 0.3);
            item.box.setFillStyle(0x000000, selected ? 0.35 : 0);
            item.label.setColor(selected ? '#c8ff00' : item.baseColor);
            item.arrow.setVisible(selected);
        });
    }

    private navigate (direction: number): void
    {
        if (this.starting || this.menuItems.length === 0) return;
        playSfx(this, 'button_hover');
        this.selectedIndex = (this.selectedIndex + direction + this.menuItems.length) % this.menuItems.length;
        this.refreshSelection();
    }

    private confirmSelection (): void
    {
        if (this.starting || this.menuItems.length === 0) return;
        this.menuItems[this.selectedIndex].action();
    }

    private bindKeys (): void
    {
        bindFullscreenKey(this);

        this.input.keyboard?.on('keydown-UP', () => this.navigate(-1));
        this.input.keyboard?.on('keydown-W', () => this.navigate(-1));
        this.input.keyboard?.on('keydown-DOWN', () => this.navigate(1));
        this.input.keyboard?.on('keydown-S', () => this.navigate(1));
        this.input.keyboard?.on('keydown-ENTER', () => this.confirmSelection());
        this.input.keyboard?.on('keydown-SPACE', () => this.confirmSelection());
        this.input.keyboard?.on('keydown-R', () => {
            if (this.mode === 'online') this.requestOnlineRematch();
            else this.startRematch();
        });
        this.input.keyboard?.on('keydown-ESC', () => this.goToMenu());
    }

    private requestOnlineRematch (): void
    {
        if (this.starting || this.rivalDisconnected || this.rematchVoted) return;
        playSfx(this, 'button_click');
        this.rematchVoted = true;
        this.statusText?.setText('WAITING FOR RIVAL...');
        this.statusText?.setColor('#ffe600');
        onlineClient.sendRematchVote('rematch');
    }

    private requestChangePaddles (): void
    {
        if (this.starting || this.rivalDisconnected) return;
        playSfx(this, 'button_click');
        onlineClient.sendRematchVote('change_paddles');
    }

    private startRematch (): void
    {
        if (this.starting) return;
        playSfx(this, 'button_click');

        const settings: GameSettings = {
            mode: this.mode,
            matchType: this.matchType,
            paddleSkinP1: this.paddleSkinP1,
            paddleSkinP2: this.paddleSkinP2,
            difficulty: this.mode === 'cpu' ? this.difficulty : undefined
        };

        this.transition(() => this.scene.start('Game', settings));
    }

    private goToMenu (): void
    {
        if (this.starting) return;
        playSfx(this, 'button_click');
        if (this.mode === 'online')
        {
            onlineClient.leaveRoom();
        }
        this.transition(() => this.scene.start('MainMenu'));
    }

    private transition (action: () => void): void
    {
        if (this.starting) return;
        this.starting = true;
        hideNavigationControls();
        this.cameras.main.fadeOut(180, 0, 0, 0);
        this.time.delayedCall(190, action);
    }
}
