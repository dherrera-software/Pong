import type { GameScene } from './scene-api';
import { onlineClient } from '../../online/client';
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
        if (s.isGameOver || s.isPaused) return;
        if (s.mode === 'online')
        {
            onlineClient.sendPauseToggle(true);
            return;
        }
        this.applyPauseLocal('PAUSED');
    }

    public applyPauseLocal (title: string): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isPaused) return;
        if (s.isCountdown)
        {
            s.cancelCountdownOverlay();
        }
        s.isPaused = true;
        s.pauseMenu.setTitle(title);
        s.pauseMenu.show();
        s.physics.world.pause();
        s.time.paused = true;
        s.tweens.pauseAll();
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
        if (s.mode === 'online')
        {
            onlineClient.sendPauseToggle(false);
            return;
        }
        this.applyResumeLocal();
    }

    public applyResumeLocal (): void
    {
        const s = this.scene;
        if (!s.isPaused) return;
        s.isPaused = false;
        s.pauseMenu.hide();
        hideNavigationControls();
        showTouchControls();
        if (s.hasPendingServeDelay())
        {
            s.startPendingServeCountdown();
        }
        else if (s.isServing)
        {
            s.resumeServeCountdown();
        }
        else
        {
            s.startResumeCountdown();
        }
    }

    public togglePause (): void
    {
        const s = this.scene;
        if (s.isGameOver)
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
        s.cancelCountdownOverlay();
        s.physics.world.resume();
        s.time.paused = false;
        s.tweens.resumeAll();
        hideNavigationControls();
        hideTouchControls();
    }
}
