export type GameMode = 'local' | 'cpu';

export type MatchType = 'classic' | 'best_of_3' | 'tennis';

export type PaddleSkin = 'white' | 'green' | 'cyan' | 'yellow' | 'pink';

export type Difficulty = 'noob' | 'medium' | 'hard' | 'inferno';

export interface GameSettings
{
    mode: GameMode;
    matchType?: MatchType;
    paddleSkin?: PaddleSkin;
    paddleSkinP1?: PaddleSkin;
    paddleSkinP2?: PaddleSkin;
    difficulty?: Difficulty;
}

export interface GameResult extends GameSettings
{
    player1Score: number;
    player2Score: number;
    winner: 1 | 2;
    suddenDeath: boolean;
}
