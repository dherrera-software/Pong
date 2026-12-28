import { BlendModes } from './utils/phaser-lite';

/**
 * Crea las texturas de partículas usadas por las chispas de colisión.
 */
export function createParticleTextures (scene: Phaser.Scene): void
{
    if (!scene.textures.exists('particle-spark'))
    {
        const spark = scene.make.graphics({}, false);
        spark.fillStyle(0xffffff, 1);
        spark.fillCircle(3, 3, 3);
        spark.fillStyle(0xffffff, 0.4);
        spark.fillCircle(3, 3, 1.5);
        spark.generateTexture('particle-spark', 6, 6);
        spark.destroy();
    }
}

/**
 * Crea el emisor de chispas de colisión usando la API de Phaser 4.
 */
export function createSparkEmitter (scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter
{
    return scene.add.particles(0, 0, 'particle-spark', {
        speed: { min: 60, max: 180 },
        scale: { start: 0.5, end: 0 },
        blendMode: BlendModes.ADD,
        lifespan: 280,
        frequency: -1,
        emitting: false,
        alpha: { start: 1, end: 0 },
        tint: 0xffffff
    }).setDepth(7);
}

/**
 * Dispara una ráfaga de chispas en una posición con un color dado.
 */
export function emitSparks (
    emitter: Phaser.GameObjects.Particles.ParticleEmitter | undefined,
    x: number,
    y: number,
    color: number,
    count: number = 6
): void
{
    if (!emitter)
    {
        return;
    }

    emitter.setPosition(x, y);
    emitter.particleTint = color;
    emitter.explode(count);
}

/**
 * Intenta crear el sistema de partículas. Si algo falla, devuelve undefined
 * para que el juego continúe sin efectos de partículas (degradación elegante).
 */
export function initParticlesSafely (
    scene: Phaser.Scene
): { spark?: Phaser.GameObjects.Particles.ParticleEmitter }
{
    try
    {
        createParticleTextures(scene);
        const spark = createSparkEmitter(scene);
        return { spark };
    }
    catch (e)
    {
        console.warn('[Particles] No se pudieron inicializar las partículas:', e);
        return {};
    }
}
