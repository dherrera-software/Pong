import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { GAME_WIDTH, GAME_HEIGHT } from '../../config/gameplay';
import { setAudioSuppressed } from '../../audio/sound';
import { setTouchZoneInverted } from '../../ui/touch-game';

/**
 * Controlador de la paleta azul:
 * - Semigod: boost de velocidad (como Star Bible) aplicado en input/physics.
 * - Yips:
 *   - 0s: al golpear la paleta azul, parpadeo con silueta curva tipo ojo cerrándose.
 *   - 20s: apaga música y SFX.
 *   - 40s: invierte controles del rival (y el orden visual de sus botones móviles).
 */
export class BlueController
{
    private silenceApplied = false;
    private invertVisualApplied = false;
    private eyelidGraphics?: Phaser.GameObjects.Graphics;
    private blinking = false;
    private blinkElapsedMs = 0;

    constructor (private readonly scene: GameScene) {}

    public update (delta: number): void
    {
        const s = this.scene;
        if (!s.blueAbilities.isEnabled() || s.isGameOver)
        {
            if (this.invertVisualApplied)
            {
                this.clearInvertVisual();
            }
            return;
        }

        if (!this.silenceApplied && s.elapsedMs >= ABILITIES.BLUE.YIPS_SILENCE_AFTER_MS) {
            this.silenceApplied = true;
            setAudioSuppressed(true);
        }

        const shouldInvert = this.shouldInvertOpponentControls();
        if (shouldInvert !== this.invertVisualApplied)
        {
            this.invertVisualApplied = shouldInvert;
            const bluePlayer = s.blueAbilities.getBluePlayer();
            const rival: 1 | 2 | null = bluePlayer === 1 ? 2 : bluePlayer === 2 ? 1 : null;
            if (rival !== null)
            {
                setTouchZoneInverted(rival, shouldInvert);
            }
        }

        if (this.blinking)
        {
            this.updateEyeBlink(delta);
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

    private ensureEyelids (): void
    {
        if (this.eyelidGraphics) return;
        this.eyelidGraphics = this.scene.add.graphics();
        this.eyelidGraphics.setDepth(30);
        this.eyelidGraphics.setVisible(false);
    }

    private playEyeBlink (): void
    {
        if (this.blinking) return;
        this.ensureEyelids();
        if (!this.eyelidGraphics) return;

        this.blinking = true;
        this.blinkElapsedMs = 0;
        this.eyelidGraphics.setVisible(true);
        this.drawEyeAperture(1);
    }

    private updateEyeBlink (delta: number): void
    {
        const duration = Math.max(220, ABILITIES.BLUE.YIPS_BLINK_DURATION_MS);
        const holdMs = 70;
        const closeMs = (duration - holdMs) * 0.42;
        const openMs = (duration - holdMs) * 0.58;

        this.blinkElapsedMs += delta;
        const t = this.blinkElapsedMs;

        if (t >= duration)
        {
            this.blinking = false;
            this.eyelidGraphics?.clear();
            this.eyelidGraphics?.setVisible(false);
            return;
        }

        let openness = 0;
        if (t < closeMs)
        {
            // Cierre rápido y natural (Cubic.In).
            const u = t / closeMs;
            openness = 1 - u * u * u;
        }
        else if (t < closeMs + holdMs)
        {
            openness = 0;
        }
        else
        {
            // Apertura ligeramente más suave (Cubic.Out).
            const u = Math.min(1, (t - closeMs - holdMs) / openMs);
            openness = 1 - Math.pow(1 - u, 3);
        }

        this.drawEyeAperture(openness);
    }

    /**
     * Dibuja dos párpados curvos en forma de almendra que se juntan en el centro,
     * estrechándose primero en las esquinas como un ojo real cerrándose.
     */
    private drawEyeAperture (openness: number): void
    {
        const g = this.eyelidGraphics;
        if (!g) return;
        g.clear();

        const cx = GAME_WIDTH / 2;
        const cy = GAME_HEIGHT / 2;
        const o = Math.max(0, Math.min(1, openness));

        if (o <= 0.01)
        {
            g.fillStyle(0x000000, 1);
            g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
            return;
        }

        // Altura máxima de apertura en el centro; al cerrarse se aplana hacia una rendija.
        const maxHalfH = GAME_HEIGHT * 0.68 * o;
        const cornerXOffset = GAME_WIDTH * 0.54;
        const steps = 20;

        // Párpado superior (relleno negro desde el borde superior hasta el arco).
        g.fillStyle(0x000000, 1);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(GAME_WIDTH, 0);
        for (let i = steps; i >= 0; i--)
        {
            const u = i / steps; // 1 -> 0
            const x = u * GAME_WIDTH;
            const norm = (x - cx) / cornerXOffset; // -1..1
            const curve = Math.max(0, 1 - norm * norm);
            const y = cy - maxHalfH * Math.pow(curve, 0.72);
            g.lineTo(x, y);
        }
        g.closePath();
        g.fillPath();

        // Párpado inferior (relleno negro desde el arco inferior hasta el borde inferior).
        g.fillStyle(0x000000, 1);
        g.beginPath();
        g.moveTo(0, GAME_HEIGHT);
        g.lineTo(GAME_WIDTH, GAME_HEIGHT);
        for (let i = steps; i >= 0; i--)
        {
            const u = i / steps;
            const x = u * GAME_WIDTH;
            const norm = (x - cx) / cornerXOffset;
            const curve = Math.max(0, 1 - norm * norm);
            const y = cy + maxHalfH * Math.pow(curve, 0.72);
            g.lineTo(x, y);
        }
        g.closePath();
        g.fillPath();

        // Sombra interior suave en el borde de ambos párpados para dar sensación de pestañas/profundidad.
        g.lineStyle(18, 0x000000, 0.38);
        g.beginPath();
        for (let i = 0; i <= steps; i++)
        {
            const x = (i / steps) * GAME_WIDTH;
            const norm = (x - cx) / cornerXOffset;
            const curve = Math.max(0, 1 - norm * norm);
            const y = cy - maxHalfH * Math.pow(curve, 0.72);
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        g.strokePath();

        g.beginPath();
        for (let i = 0; i <= steps; i++)
        {
            const x = (i / steps) * GAME_WIDTH;
            const norm = (x - cx) / cornerXOffset;
            const curve = Math.max(0, 1 - norm * norm);
            const y = cy + maxHalfH * Math.pow(curve, 0.72);
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        g.strokePath();
    }

    private clearInvertVisual (): void
    {
        this.invertVisualApplied = false;
        setTouchZoneInverted(1, false);
        setTouchZoneInverted(2, false);
    }

    public resetRound (): void
    {
        // El efecto Yips es por tiempo de partido, no por ronda.
    }

    public clearEffects (): void
    {
        this.blinking = false;
        this.blinkElapsedMs = 0;
        if (this.eyelidGraphics)
        {
            this.eyelidGraphics.clear();
            this.eyelidGraphics.setVisible(false);
        }
        if (this.invertVisualApplied)
        {
            this.clearInvertVisual();
        }
        if (this.silenceApplied) {
            setAudioSuppressed(false);
            this.silenceApplied = false;
        }
    }

    public destroy (): void
    {
        this.clearEffects();
        this.eyelidGraphics?.destroy();
        this.eyelidGraphics = undefined;
    }
}
