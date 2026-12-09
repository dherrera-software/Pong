import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { GAME_WIDTH, GAME_HEIGHT } from '../../config/gameplay';
import { setAudioSuppressed } from '../../audio/sound';

/**
 * Controlador de la paleta azul:
 * - Semigod: boost de velocidad (como Star Bible) aplicado en input/physics.
 * - Yips:
 *   - 0s: al golpear la paleta azul, parpadeo tipo ojo.
 *   - 20s: apaga música y SFX.
 *   - 40s: invierte controles del rival.
 */
export class BlueController
{
    private silenceApplied = false;
    private topLid?: Phaser.GameObjects.Rectangle;
    private bottomLid?: Phaser.GameObjects.Rectangle;
    private blinking = false;

    constructor (private readonly scene: GameScene) {}

    public update (_delta: number): void
    {
        const s = this.scene;
        if (!s.blueAbilities.isEnabled() || s.isGameOver) return;

        if (!this.silenceApplied && s.elapsedMs >= ABILITIES.BLUE.YIPS_SILENCE_AFTER_MS) {
            this.silenceApplied = true;
            setAudioSuppressed(true);
        }
    }

    public shouldInvertOpponentControls (): boolean
    {
        const s = this.scene;
        return s.blueAbilities.isEnabled() && s.elapsedMs >= ABILITIES.BLUE.YIPS_INVERT_AFTER_MS;
    }

    /** Llamar cuando la paleta azul golpea la pelota. */
    public onBluePaddleHit (): void
    {
        const s = this.scene;
        if (!s.blueAbilities.isEnabled()) return;
        if (s.elapsedMs < ABILITIES.BLUE.YIPS_BLINK_AFTER_MS) return;
        this.playEyeBlink();
    }

    private ensureLids (): void
    {
        if (this.topLid && this.bottomLid) return;
        const s = this.scene;
        this.topLid = s.add.rectangle(GAME_WIDTH / 2, -GAME_HEIGHT / 4, GAME_WIDTH, GAME_HEIGHT / 2, 0x000000, 1);
        this.topLid.setDepth(30);
        this.topLid.setVisible(false);
        this.bottomLid = s.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT + GAME_HEIGHT / 4, GAME_WIDTH, GAME_HEIGHT / 2, 0x000000, 1);
        this.bottomLid.setDepth(30);
        this.bottomLid.setVisible(false);
    }

    private playEyeBlink (): void
    {
        if (this.blinking) return;
        this.ensureLids();
        if (!this.topLid || !this.bottomLid) return;

        this.blinking = true;
        const s = this.scene;
        const duration = ABILITIES.BLUE.YIPS_BLINK_DURATION_MS;
        const hold = 40;
        const half = Math.max(0, (duration - hold) / 2);

        this.topLid.setVisible(true);
        this.bottomLid.setVisible(true);
        this.topLid.y = -GAME_HEIGHT / 4;
        this.bottomLid.y = GAME_HEIGHT + GAME_HEIGHT / 4;

        s.tweens.add({
            targets: this.topLid,
            y: GAME_HEIGHT / 4,
            duration: half,
            ease: 'Sine.In',
            yoyo: true,
            hold
        });
        s.tweens.add({
            targets: this.bottomLid,
            y: GAME_HEIGHT - GAME_HEIGHT / 4,
            duration: half,
            ease: 'Sine.In',
            yoyo: true,
            hold,
            onComplete: () => {
                this.blinking = false;
                if (this.topLid) { this.topLid.setVisible(false); this.topLid.y = -GAME_HEIGHT / 4; }
                if (this.bottomLid) { this.bottomLid.setVisible(false); this.bottomLid.y = GAME_HEIGHT + GAME_HEIGHT / 4; }
            }
        });
    }

    public resetRound (): void
    {
        // El efecto Yips es por tiempo de partido, no por ronda.
    }

    public clearEffects (): void
    {
        this.blinking = false;
        if (this.topLid) { this.scene.tweens.killTweensOf(this.topLid); this.topLid.setVisible(false); this.topLid.y = -GAME_HEIGHT / 4; }
        if (this.bottomLid) { this.scene.tweens.killTweensOf(this.bottomLid); this.bottomLid.setVisible(false); this.bottomLid.y = GAME_HEIGHT + GAME_HEIGHT / 4; }
        if (this.silenceApplied) {
            setAudioSuppressed(false);
            this.silenceApplied = false;
        }
    }

    public destroy (): void
    {
        this.clearEffects();
        this.topLid?.destroy();
        this.bottomLid?.destroy();
        this.topLid = undefined;
        this.bottomLid = undefined;
    }
}
