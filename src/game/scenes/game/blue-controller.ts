import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { GAME_WIDTH, GAME_HEIGHT } from '../../config/gameplay';
import { setAudioSuppressed } from '../../audio/sound';
import { setTouchZoneInverted } from '../../ui/touch-game';

const EYE_TEX_KEY = 'blue-yips-eye-blink';
const EYE_TEX_W = 400;
const EYE_TEX_H = 300;

/**
 * Controlador de la paleta azul:
 * - Semigod: boost de velocidad (como Star Bible) aplicado en input/physics.
 * - Yips:
 *   - 0s: al golpear la paleta azul, parpadeo cinematográfico tipo ojo real.
 *   - 20s: apaga música y SFX.
 *   - 40s: invierte controles del rival (y el orden visual de sus botones móviles).
 */
export class BlueController
{
    private silenceApplied = false;
    private invertVisualApplied = false;
    private eyeCanvasTex?: Phaser.Textures.CanvasTexture;
    private eyeOverlay?: Phaser.GameObjects.Image;
    private blinking = false;
    private blinkElapsedMs = 0;

    constructor (private readonly scene: GameScene) {}

    public isSilenceActive (): boolean
    {
        return this.silenceApplied;
    }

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
            if (s.mode !== 'online') setAudioSuppressed(true);
        }

        const shouldInvert = this.shouldInvertOpponentControls();
        if (shouldInvert !== this.invertVisualApplied)
        {
            this.invertVisualApplied = shouldInvert;
            const bluePlayer = s.blueAbilities.getBluePlayer();
            const rival: 1 | 2 | null = bluePlayer === 1 ? 2 : bluePlayer === 2 ? 1 : null;
            if (rival !== null && s.mode !== 'online')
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
        s.emitOnlineFx({ type: 'yips_blink' });
    }

    private ensureEyeOverlay (): void
    {
        if (this.eyeOverlay && this.eyeCanvasTex) return;
        const s = this.scene;

        if (s.textures.exists(EYE_TEX_KEY))
        {
            const existing = s.textures.get(EYE_TEX_KEY);
            if (existing && typeof (existing as Phaser.Textures.CanvasTexture).getContext === 'function')
            {
                this.eyeCanvasTex = existing as Phaser.Textures.CanvasTexture;
            }
            else
            {
                s.textures.remove(EYE_TEX_KEY);
            }
        }

        if (!this.eyeCanvasTex)
        {
            const created = s.textures.createCanvas(EYE_TEX_KEY, EYE_TEX_W, EYE_TEX_H);
            if (!created) return;
            this.eyeCanvasTex = created;
        }

        this.eyeOverlay = s.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, EYE_TEX_KEY);
        this.eyeOverlay.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        this.eyeOverlay.setDepth(30);
        this.eyeOverlay.setVisible(false);
    }

    private playEyeBlink (): void
    {
        if (this.blinking) return;
        this.ensureEyeOverlay();
        if (!this.eyeOverlay || !this.eyeCanvasTex) return;

        this.blinking = true;
        this.blinkElapsedMs = 0;
        this.eyeOverlay.setVisible(true);
        this.renderEyeFrame(1);
    }

    private updateEyeBlink (delta: number): void
    {
        const duration = Math.max(240, ABILITIES.BLUE.YIPS_BLINK_DURATION_MS);
        const holdMs = 85;
        const closeMs = (duration - holdMs) * 0.40;
        const openMs = (duration - holdMs) * 0.60;

        this.blinkElapsedMs += delta;
        const t = this.blinkElapsedMs;

        if (t >= duration)
        {
            this.blinking = false;
            this.eyeOverlay?.setVisible(false);
            return;
        }

        let openness = 0;
        if (t < closeMs)
        {
            // Cierre rápido y pesado (Cubic.In).
            const u = t / closeMs;
            openness = 1 - u * u * u;
        }
        else if (t < closeMs + holdMs)
        {
            openness = 0;
        }
        else
        {
            // Apertura progresiva más suave (Cubic.Out).
            const u = Math.min(1, (t - closeMs - holdMs) / openMs);
            openness = 1 - Math.pow(1 - u, 3);
        }

        this.renderEyeFrame(openness);
    }

    /**
     * Renderiza un parpadeo POV cinematográfico desenfocado sobre CanvasTexture:
     * - El párpado superior baja mucho más que el inferior (cierre bajo la línea media).
     * - La apertura ovalada/almendrada se estrecha con bordes muy difuminados (sin efecto cortina).
     * - La escena se atenúa suavemente al juntarse los párpados.
     */
    private renderEyeFrame (openness: number): void
    {
        const tex = this.eyeCanvasTex;
        if (!tex) return;
        const ctx = tex.context;
        const w = EYE_TEX_W;
        const h = EYE_TEX_H;
        const o = Math.max(0, Math.min(1, openness));

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, w, h);

        // Velo negro completo (párpados cerrados).
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, w, h);

        if (o > 0.015)
        {
            // Apertura circular desenfocada que se cierra suavemente hacia el centro-inferior.
            const cx = w * 0.5;
            const cy = h * (0.50 + 0.08 * (1 - o));
            const r = Math.max(w, h) * 0.68 * Math.pow(o, 0.88);

            ctx.globalCompositeOperation = 'destination-out';
            ctx.translate(cx, cy);

            const grad = ctx.createRadialGradient(0, 0, r * 0.36, 0, 0, r);
            grad.addColorStop(0.0, 'rgba(0, 0, 0, 1)');
            grad.addColorStop(0.56, 'rgba(0, 0, 0, 0.98)');
            grad.addColorStop(0.76, 'rgba(0, 0, 0, 0.62)');
            grad.addColorStop(0.90, 'rgba(0, 0, 0, 0.18)');
            grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.setTransform(1, 0, 0, 1, 0, 0);

            // Atenuación ambiental sutil mientras el ojo se cierra.
            const dimAlpha = Math.pow(1 - o, 1.4) * 0.42;
            if (dimAlpha > 0.01)
            {
                ctx.globalCompositeOperation = 'source-over';
                ctx.fillStyle = `rgba(0, 0, 0, ${dimAlpha.toFixed(3)})`;
                ctx.fillRect(0, 0, w, h);
            }
        }

        ctx.restore();
        tex.refresh();
    }

    private clearInvertVisual (): void
    {
        this.invertVisualApplied = false;
        if (this.scene.mode !== 'online')
        {
            setTouchZoneInverted(1, false);
            setTouchZoneInverted(2, false);
        }
    }

    public resetRound (): void
    {
        // El efecto Yips es por tiempo de partido, no por ronda.
    }

    public clearEffects (): void
    {
        this.blinking = false;
        this.blinkElapsedMs = 0;
        if (this.eyeOverlay)
        {
            this.eyeOverlay.setVisible(false);
        }
        if (this.invertVisualApplied)
        {
            this.clearInvertVisual();
        }
        if (this.silenceApplied) {
            if (this.scene.mode !== 'online') setAudioSuppressed(false);
            this.silenceApplied = false;
        }
    }

    public destroy (): void
    {
        this.clearEffects();
        this.eyeOverlay?.destroy();
        this.eyeOverlay = undefined;
        this.eyeCanvasTex = undefined;
    }
}
