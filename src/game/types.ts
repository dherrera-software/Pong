export type GameMode = 'local' | 'cpu' | 'online';

export type MatchType = 'classic' | 'best_of_3' | 'tennis';

export type PaddleSkin = 'white' | 'green' | 'cyan' | 'yellow' | 'pink' | 'purple' | 'orange' | 'red' | 'gray' | 'black' | 'blue' | 'gold' | 'brown' | 'dark_green';

export type CpuPaddleChoice = 'null' | PaddleSkin;

export type Difficulty = 'noob' | 'medium' | 'hard' | 'inferno';

export interface GameSettings
{
    mode: GameMode;
    matchType?: MatchType;
    paddleSkin?: PaddleSkin;
    paddleSkinP1?: PaddleSkin;
    paddleSkinP2?: PaddleSkin;
    difficulty?: Difficulty;
    onlineRole?: 'host' | 'guest';
    hostNickname?: string;
    guestNickname?: string;
    roomCode?: string;
}

export interface GameResult extends GameSettings
{
    player1Score: number;
    player2Score: number;
    winner: 1 | 2;
    suddenDeath: boolean;
}
