import type { GameScene } from './scene-api';

/**
 * Dueños del hielo. La paleta celeste posee World of Ice de forma permanente;
 * la paleta blanca puede obtenerlo temporalmente como habilidad secreta.
 * Ambas fuentes deben coexistir: la habilidad blanca no le quita el hielo a la celeste.
 */

/** Jugador con paleta celeste, dueño natural del hielo. */
export function getCyanIcePlayer (scene: GameScene): 1 | 2 | null
{
    if (scene.paddleSkinP1 === 'cyan') return 1;
    if (scene.paddleSkinP2 === 'cyan') return 2;
    return null;
}

/** Dueño natural del hielo cuando no hay manager de paleta blanca activo (atajos 1P). */
export function getNaturalIceOwner (scene: GameScene): 1 | 2 | null
{
    return getCyanIcePlayer(scene) ?? (scene.randomWhiteManager?.isEnabled() ? null : scene.icePlayer);
}

/** Jugador blanco que tiene activa la habilidad oculta World of Ice. */
export function getWhiteHiddenIcePlayer (scene: GameScene): 1 | 2 | null
{
    const manager = scene.randomWhiteManager;
    if (!manager?.isEnabled()) return null;
    if (manager.getCurrentAbility() !== 'world_of_ice') return null;
    return manager.getWhitePlayer();
}

/** Comprueba si quien golpeó la bola puede romper todos los cristales y congelar al rival. */
export function isIceOwnerHit (scene: GameScene, player: 1 | 2 | null): boolean
{
    if (player === null) return false;
    return player === getCyanIcePlayer(scene) || player === getWhiteHiddenIcePlayer(scene);
}
