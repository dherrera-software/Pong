import { Geom } from 'phaser';
import { playSfx } from '../audio/sound';
import {
    BALL_RADIUS,
    COLORS,
    GAME_HEIGHT,
    GAME_WIDTH,
    PADDLE_HEIGHT,
    PADDLE_WIDTH,
    RETRO_FONT
} from '../config/gameplay';

export interface NeonButtonOptions
{
    x: number;
    y: number;
    label: string;
    accent: number;
    onClick: () => void;
    width?: number;
    height?: number;
    fontSize?: number;
    fillAlpha?: number;
}

export function colorToHex (color: number): string
{
    return `#${color.toString(16).padStart(6, '0')}`;
}

/** Draws a retro-style black background with a dashed center line */
export function drawNeonGrid (scene: Phaser.Scene, width = GAME_WIDTH, height = GAME_HEIGHT): Phaser.GameObjects.Graphics
{
    const grid = scene.add.graphics();

    // Solid black background
    grid.fillStyle(COLORS.background, 1);
    grid.fillRect(0, 0, width, height);

    // Dashed center line (retro style)
    grid.lineStyle(2, 0xffffff, 0.3);
    for (let y = 0; y < height; y += 24)
    {
        grid.lineBetween(width / 2, y, width / 2, Math.min(y + 12, height));
    }

    // Thin border
    grid.lineStyle(1, 0xffffff, 0.15);
    grid.strokeRect(1, 1, width - 2, height - 2);

    return grid;
}

export function createGameTextures (scene: Phaser.Scene): void
{
    if (!scene.textures.exists('neon-ball'))
    {
        const size = 60; // larger canvas for glow
        const cx = size / 2;
        const ballGraphics = scene.make.graphics({}, false);

        // outer glow halos
        ballGraphics.fillStyle(0x99bbff, 0.07);
        ballGraphics.fillCircle(cx, cx, 24);

        ballGraphics.fillStyle(0xddeeff, 0.15);
        ballGraphics.fillCircle(cx, cx, 18);

        ballGraphics.fillStyle(0xffffff, 0.32);
        ballGraphics.fillCircle(cx, cx, 13);

        // solid core
        ballGraphics.fillStyle(0xffffff, 1);
        ballGraphics.fillCircle(cx, cx, BALL_RADIUS);

        // inner shine spot
        ballGraphics.fillStyle(0xffffff, 0.85);
        ballGraphics.fillCircle(cx - 3, cx - 3, 4);

        ballGraphics.generateTexture('neon-ball', size, size);
        ballGraphics.destroy();
    }

    createPaddleTexture(scene, 'neon-paddle-p1', COLORS.player1);
    createPaddleTexture(scene, 'neon-paddle-p2', COLORS.player2);
}

function createPaddleTexture (scene: Phaser.Scene, key: string, color: number): void
{
    if (scene.textures.exists(key))
    {
        return;
    }

    const w = PADDLE_WIDTH;
    const h = PADDLE_HEIGHT;
    // Render on a larger canvas to include glow halo
    const canvasW = w + 48;
    const canvasH = h + 48;
    const ox = 24; // offset from glow edge to paddle top-left
    const oy = 24;
    const graphics = scene.make.graphics({}, false);

    // --- outer glow layers (ADD blend is not available on RenderTexture, so we approximate with decreasing alpha rects) ---
    graphics.fillStyle(color, 0.07);
    graphics.fillRoundedRect(ox - 18, oy - 18, w + 36, h + 36, 18);

    graphics.fillStyle(color, 0.14);
    graphics.fillRoundedRect(ox - 11, oy - 11, w + 22, h + 22, 12);

    graphics.fillStyle(color, 0.26);
    graphics.fillRoundedRect(ox - 6, oy - 6, w + 12, h + 12, 8);

    // --- main solid body ---
    graphics.fillStyle(color, 1);
    graphics.fillRoundedRect(ox, oy, w, h, 3);

    // --- inner highlight stripe (vertical white band to simulate depth / shine) ---
    graphics.fillStyle(0xffffff, 0.45);
    graphics.fillRoundedRect(ox + 3, oy + 8, Math.max(3, w - 6), h - 16, 2);

    graphics.generateTexture(key, canvasW, canvasH);
    graphics.destroy();
}

export function bindFullscreenKey (scene: Phaser.Scene): void
{
    // Eliminar listeners previos para evitar ejecuciones duplicadas si la escena se reinicia
    scene.input.keyboard?.off('keydown-F');

    scene.input.keyboard?.on('keydown-F', (event: KeyboardEvent) => {
        if (event.repeat)
        {
            return;
        }

        toggleGameFullscreen(scene);
    });
}

/**
 * Alterna de forma universal y robusta la pantalla completa tanto en PC (tecla F)
 * como en navegadores web modernos, interactuando con document.fullscreenElement
 * y con scene.scale de Phaser.
 */
export function toggleGameFullscreen (scene?: Phaser.Scene): void
{
    if (typeof document === 'undefined') return;

    const doc = document as any;
    const isDocFs = !!(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
    );
    const isPhaserFs = scene ? scene.scale.isFullscreen : false;

    if (isDocFs || isPhaserFs)
    {
        if (scene && scene.scale.isFullscreen)
        {
            try {
                scene.scale.stopFullscreen();
            } catch (e) {
                console.warn('[Fullscreen] error stopFullscreen:', e);
            }
        }

        const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen || doc.msExitFullscreen;
        if (exit && (doc.fullscreenElement || doc.webkitFullscreenElement))
        {
            try {
                exit.call(doc).catch(() => {});
            } catch (e) {
                console.warn('[Fullscreen] error exit document:', e);
            }
        }
    }
    else
    {
        // Si tenemos la escena de Phaser y soporta fullscreen, usamos startFullscreen
        if (scene && scene.scale)
        {
            try {
                scene.scale.startFullscreen();
                return;
            } catch (e) {
                console.warn('[Fullscreen] fallback a DOM documentElement:', e);
            }
        }

        // Fallback DOM si Phaser fallara
        const target = document.getElementById('app') || document.documentElement;
        const req = (target as any).requestFullscreen ||
                    (target as any).webkitRequestFullscreen ||
                    (target as any).mozRequestFullScreen ||
                    (target as any).msRequestFullscreen;
        if (req)
        {
            try {
                req.call(target).catch(() => {});
            } catch (e) {
                console.warn('[Fullscreen] error requestFullscreen:', e);
            }
        }
    }
}

export function createNeonButton (scene: Phaser.Scene, options: NeonButtonOptions): Phaser.GameObjects.Container
{
    const width = options.width ?? 360;
    const height = options.height ?? 54;

    const background = scene.add.rectangle(0, 0, width, height, 0x000000, 0)
        .setStrokeStyle(1, 0xffffff, 0.3);
    const label = scene.add.text(0, 0, options.label, {
        fontFamily: RETRO_FONT,
        fontSize: options.fontSize ?? 16,
        color: '#ffffff'
    }).setOrigin(0.5);

    const button = scene.add.container(options.x, options.y, [ background, label ]);
    button.setSize(width, height);

    const hitPadding = 14;
    button.setInteractive(
        new Geom.Rectangle(
            -width / 2 - hitPadding,
            -height / 2 - hitPadding,
            width + hitPadding * 2,
            height + hitPadding * 2
        ),
        Geom.Rectangle.Contains
    );

    button.on('pointerover', () => {
        playSfx(scene, 'button_hover');
        scene.tweens.killTweensOf(button);
        scene.tweens.add({ targets: button, scaleX: 1.02, scaleY: 1.02, duration: 80, ease: 'Quad.Out' });
        label.setColor('#c8ff00');
    });

    button.on('pointerout', () => {
        scene.tweens.killTweensOf(button);
        scene.tweens.add({ targets: button, scaleX: 1, scaleY: 1, duration: 80, ease: 'Quad.Out' });
        label.setColor('#ffffff');
    });

    button.on('pointerdown', options.onClick);

    return button;
}
