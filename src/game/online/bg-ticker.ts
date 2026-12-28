import { Core } from 'phaser';
import { onlineClient } from './client';

const TICK_INTERVAL_MS = 16;
const MAX_STEP_DELTA_MS = 50;
const RAF_STALL_THRESHOLD_MS = 80;

/**
 * Conecta un ticker en Web Worker (o fallback setInterval) al `Phaser.Game`
 * mientras exista una sala Online activa. Si la pestaña del Host queda oculta
 * o cubierta y Chrome pausa/estrangula `requestAnimationFrame`, avanza
 * simulación y física (`PRE_STEP` → `STEP` → `scene.update` → `POST_STEP`)
 * a tiempo real (~1.0×) sin renderizar WebGL innecesariamente.
 */
export function attachOnlineBackgroundTicker(game: Phaser.Game): () => void {
    let worker: Worker | null = null;
    let fallbackTimer: number | null = null;
    let running = false;
    let lastRafAt = performance.now();
    let lastTickAt = performance.now();

    const onPostRender = () => {
        lastRafAt = performance.now();
        lastTickAt = lastRafAt;
    };

    const tickIfStalled = () => {
        if (game.isPaused || !game.isBooted) return;
        if (onlineClient.getState().room === null) return;

        const now = performance.now();
        const rafStalled = document.hidden || (now - lastRafAt >= RAF_STALL_THRESHOLD_MS);
        if (!rafStalled) return;

        const rawDelta = now - lastTickAt;
        if (rawDelta < TICK_INTERVAL_MS - 2) return;

        // Si pasó demasiado tiempo desde el último tick, repartir en sub-pasos <= 50ms.
        let remaining = Math.min(rawDelta, 250);
        let stepTime = lastTickAt;
        lastTickAt = now;

        while (remaining > 0) {
            const delta = Math.min(MAX_STEP_DELTA_MS, remaining);
            stepTime += delta;
            remaining -= delta;

            game.events.emit(Core.Events.PRE_STEP, stepTime, delta);
            game.events.emit(Core.Events.STEP, stepTime, delta);
            game.scene.update(stepTime, delta);
            game.events.emit(Core.Events.POST_STEP, stepTime, delta);
        }
    };

    const start = () => {
        if (running) return;
        running = true;
        lastRafAt = performance.now();
        lastTickAt = lastRafAt;
        game.sound.pauseOnBlur = false;
        game.events.on(Core.Events.POST_RENDER, onPostRender);

        if (typeof Worker !== 'undefined') {
            try {
                const url = `${import.meta.env.BASE_URL}online-ticker.js`;
                worker = new Worker(url);
                worker.onmessage = tickIfStalled;
                worker.onerror = () => {
                    worker?.terminate();
                    worker = null;
                    if (running && fallbackTimer === null) {
                        fallbackTimer = window.setInterval(tickIfStalled, TICK_INTERVAL_MS);
                    }
                };
                worker.postMessage('start');
                return;
            } catch {
                worker = null;
            }
        }

        fallbackTimer = window.setInterval(tickIfStalled, TICK_INTERVAL_MS);
    };

    const stop = () => {
        if (!running) return;
        running = false;
        game.sound.pauseOnBlur = true;
        game.events.off(Core.Events.POST_RENDER, onPostRender);

        if (worker) {
            worker.postMessage('stop');
            worker.terminate();
            worker = null;
        }
        if (fallbackTimer !== null) {
            window.clearInterval(fallbackTimer);
            fallbackTimer = null;
        }
    };

    const onVisibility = () => {
        if (!document.hidden) {
            lastRafAt = performance.now();
            lastTickAt = lastRafAt;
            game.loop.resetDelta();
        }
    };

    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = onlineClient.subscribe((state) => {
        if (state.room !== null) start();
        else stop();
    });

    if (onlineClient.getState().room !== null) {
        start();
    }

    return () => {
        unsubscribe();
        document.removeEventListener('visibilitychange', onVisibility);
        stop();
    };
}
