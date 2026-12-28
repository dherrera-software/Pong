/**
 * Same-origin Web Worker ticker for Online mode.
 * Keeps the authoritative Host game loop ticking at ~60 Hz even when
 * its browser tab is hidden/backgrounded and requestAnimationFrame is paused.
 */
let timer = null;

self.onmessage = function (e) {
    if (e.data === 'start') {
        if (timer !== null) return;
        timer = setInterval(function () {
            self.postMessage('tick');
        }, 16);
    } else if (e.data === 'stop') {
        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }
    }
};
