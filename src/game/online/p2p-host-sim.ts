import type {
    GameFxEvent,
    GameSnapshotPayload,
    GuestInputPayload,
    OnlineGameResult,
    OnlineMatchSettings,
    PauseStatePayload,
} from '../../../shared/online-protocol';
import { ServerMatchSim } from '../../../server/sim/server-match-sim';

export interface P2pHostSimCallbacks {
    onLocalSnapshot(snapshot: GameSnapshotPayload): void;
    onLocalFx(events: GameFxEvent[]): void;
    onLocalPause(state: PauseStatePayload): void;
    onSendState(msg: { type: 'game_snapshot'; snapshot: GameSnapshotPayload }): void;
    onSendEvent(msg: { type: 'game_fx'; events: GameFxEvent[] } | { type: 'pause_state'; state: PauseStatePayload }): void;
    onGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void;
}

/**
 * Ejecuta `ServerMatchSim` en el navegador del Host cuando ambos pares abren
 * el canal WebRTC P2P directo. Usa `public/online-ticker.js` (Web Worker)
 * para mantener `60 Hz` estables incluso si la pestaña pasa a segundo plano.
 */
export class P2pHostSim {
    private sim: ServerMatchSim | null = null;
    private worker: Worker | null = null;
    private fallbackTimer: number | null = null;
    private lastTickAt = 0;
    private hostNickname = 'HOST';
    private guestNickname = 'GUEST';
    private paused = false;

    constructor(private readonly cb: P2pHostSimCallbacks) {}

    public isRunning(): boolean {
        return this.sim !== null;
    }

    public start(settings: OnlineMatchSettings): void {
        this.stop();
        this.hostNickname = settings.hostNickname;
        this.guestNickname = settings.guestNickname;
        this.paused = false;

        this.sim = new ServerMatchSim(
            {
                roomCode: settings.roomCode,
                matchType: settings.matchType,
                paddleSkinP1: settings.paddleSkinP1,
                paddleSkinP2: settings.paddleSkinP2,
                hostNickname: settings.hostNickname,
                guestNickname: settings.guestNickname,
            },
            {
                onSnapshot: (snapshot) => {
                    this.cb.onLocalSnapshot(snapshot);
                    this.cb.onSendState({ type: 'game_snapshot', snapshot });
                },
                onFx: (events) => {
                    this.cb.onLocalFx(events);
                    this.cb.onSendEvent({ type: 'game_fx', events });
                },
                onGameOver: (result) => {
                    this.stop();
                    this.cb.onGameOver(result);
                },
            }
        );

        this.lastTickAt = performance.now();
        this.startLoop();
    }

    public setInput(player: 1 | 2, input: GuestInputPayload): void {
        this.sim?.setPlayerInput(player, input, Date.now());
    }

    public togglePause(by: 1 | 2, paused: boolean): void {
        if (!this.sim) return;
        this.paused = paused;
        this.sim.setPaused(paused);
        const state: PauseStatePayload = {
            paused,
            byNickname: by === 1 ? this.hostNickname : this.guestNickname,
            resumeCountdown: !paused,
        };
        this.cb.onLocalPause(state);
        this.cb.onSendEvent({ type: 'pause_state', state });
    }

    public isPaused(): boolean {
        return this.paused;
    }

    public stop(): void {
        if (this.worker) {
            try { this.worker.postMessage('stop'); this.worker.terminate(); } catch { /* noop */ }
            this.worker = null;
        }
        if (this.fallbackTimer !== null) {
            window.clearInterval(this.fallbackTimer);
            this.fallbackTimer = null;
        }
        if (this.sim) {
            this.sim.destroy();
            this.sim = null;
        }
        this.paused = false;
    }

    private tick = (): void => {
        if (!this.sim) return;
        const now = performance.now();
        const rawDelta = now - this.lastTickAt;
        if (rawDelta < 12) return;
        let remaining = Math.min(rawDelta, 100);
        this.lastTickAt = now;
        const wallNow = Date.now();
        while (remaining > 0 && this.sim) {
            const delta = Math.min(50, remaining);
            remaining -= delta;
            this.sim.step(delta, wallNow);
        }
    };

    private startLoop(): void {
        if (typeof Worker !== 'undefined') {
            try {
                const url = `${import.meta.env.BASE_URL}online-ticker.js`;
                const worker = new Worker(url);
                worker.onmessage = this.tick;
                worker.onerror = () => {
                    if (this.worker !== worker) return;
                    worker.terminate();
                    this.worker = null;
                    if (this.sim && this.fallbackTimer === null) {
                        this.fallbackTimer = window.setInterval(this.tick, 16);
                    }
                };
                this.worker = worker;
                worker.postMessage('start');
                return;
            } catch {
                this.worker = null;
            }
        }
        this.fallbackTimer = window.setInterval(this.tick, 16);
    }
}
