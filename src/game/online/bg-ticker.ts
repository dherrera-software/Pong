import { onlineClient } from './client';

/**
 * En modo 100% servidor autoritativo ningún navegador simula la partida, por lo que
 * ya no se requiere un loop en Web Worker. Solo mantiene el audio activo al perder
 * foco durante una sala Online y resetea el delta de Phaser al volver a la pestaña.
 */
export function attachOnlineBackgroundTicker(game: Phaser.Game): () => void {
    let inRoom = false;

    const onVisibility = () => {
        if (!document.hidden && game.isBooted) {
            game.loop.resetDelta();
        }
    };

    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = onlineClient.subscribe((state) => {
        const nextInRoom = state.room !== null;
        if (nextInRoom === inRoom) return;
        inRoom = nextInRoom;
        game.sound.pauseOnBlur = !inRoom;
    });

    return () => {
        unsubscribe();
        document.removeEventListener('visibilitychange', onVisibility);
        game.sound.pauseOnBlur = true;
    };
}
