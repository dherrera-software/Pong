import type { GameScene } from './scene-api';
import {
    hideNavigationControls,
    hideTouchControls,
    showNavigationControls,
    showTouchControls,
} from '../../ui/touch-controls';

/** Control de pausa: estado, menú y navegación (teclado y táctil). */
export class PauseController
{
    constructor (private readonly scene: GameScene)
    {
    }

    public pauseGame (): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isCountdown || s.isPaused) return;
        s.isPaused = true;
        s.pauseMenu.show();
        s.physics.world.pause();
        s.ballTrail?.update(s.ball.x, s.ball.y, false);
        hideTouchControls();
        showNavigationControls({
            onNavigate: (dir) => {
                if (dir === 'up') this.movePauseSelection(-1);
                else if (dir === 'down') this.movePauseSelection(1);
            },
            onSelect: () => this.confirmPauseSelection(),
            onBack: () => this.resumeGame()
        });
    }

    public resumeGame (): void
    {
        const s = this.scene;
        if (!s.isPaused) return;
        s.isPaused = false;
        s.pauseMenu.hide();
        s.physics.world.resume();
        hideNavigationControls();
        showTouchControls();
    }

    public togglePause (): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isCountdown)
        {
            return;
        }

        if (s.isPaused)
        {
            this.resumeGame();
        }
        else
        {
            this.pauseGame();
        }
    }

    public movePauseSelection (direction: number, event?: KeyboardEvent): void
    {
        if (event?.repeat)
        {
            return;
        }

        this.scene.pauseMenu.moveSelection(direction);
    }

    public confirmPauseSelection (event?: KeyboardEvent): void
    {
        if (event?.repeat)
        {
            return;
        }

        this.scene.pauseMenu.confirm();
    }

    public hidePauseMenu (): void
    {
        const s = this.scene;
        s.isPaused = false;
        s.pauseMenu.hide();
        s.physics.world.resume();
        hideNavigationControls();
        showTouchControls();
    }
}
