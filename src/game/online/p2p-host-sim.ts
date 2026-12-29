import type {
    GameFxEvent,
    GameSnapshotPayload,
    GuestInputPayload,
    OnlineGameResult,
    OnlineMatchSettings,
    PauseStatePayload,
} from '../../../shared/online-protocol';
import { ServerMatchSim } from '../../../server/sim/server-match-sim';

const STEP_MS = 1000 / 60;

export interface P2pHostSimCallbacks {
    onLocalSnapshot(snapshot: GameSnapshotPayload): void;
    onLocalFx(events: GameFxEvent[]): void;
    onLocalPause(state: PauseStatePayload): void;
    onSendState(msg: { type: 'game_snapshot'; snapshot: GameSnapshotPayload }): void;
    onSendEvent(msg: { type: 'game_fx'; events: GameFxEvent[] } | { type: 'pause_state'; state: PauseStatePayload }): void;
    onPauseRematch(): void;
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
    private accumMs = 0;
    private hostNickname = 'HOST';
    private guestNickname = 'GUEST';
    private paused = false;
    private pausedBy = '';
    private resumeP1 = false;
    private resumeP2 = false;
    private rematchP1 = false;
    private rematchP2 = false;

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
        this.accumMs = 0;
        this.startLoop();
    }

    public setInput(player: 1 | 2, input: GuestInputPayload): void {
        this.sim?.setPlayerInput(player, input, Date.now());
    }

    public togglePause(by: 1 | 2, paused: boolean): void {
        if (!this.sim) return;
        const nickname = by === 1 ? this.hostNickname : this.guestNickname;
        if (paused) {
            if (this.paused) return;
            this.paused = true;
            this.pausedBy = nickname;
            this.clearPauseVotes();
            this.sim.setPaused(true);
            this.emitPauseState(nickname, false);
            return;
        }
        if (!this.paused) return;
        if (by === 1) { this.resumeP1 = true; this.rematchP1 = false; }
        else { this.resumeP2 = true; this.rematchP2 = false; }

        if (this.resumeP1 && this.resumeP2) {
            this.paused = false;
            this.clearPauseVotes();
            this.sim.setPaused(false);
            this.emitPauseState(nickname, true);
        } else {
            this.emitPauseState(this.pausedBy, false);
        }
    }

    public votePauseRematch(by: 1 | 2): void {
        if (!this.sim || !this.paused) return;
        if (by === 1) { this.rematchP1 = true; this.resumeP1 = false; }
        else { this.rematchP2 = true; this.resumeP2 = false; }
        if (this.rematchP1 && this.rematchP2) {
            this.cb.onPauseRematch();
            return;
        }
        this.emitPauseState(this.pausedBy, false);
    }

    private emitPauseState(byNickname: string, resumeCountdown: boolean): void {
        const state: PauseStatePayload = {
            paused: this.paused,
            byNickname,
            resumeCountdown,
            resumeP1: this.resumeP1,
            resumeP2: this.resumeP2,
            rematchP1: this.rematchP1,
            rematchP2: this.rematchP2,
        };
        this.cb.onLocalPause(state);
        this.cb.onSendEvent({ type: 'pause_state', state });
    }

    private clearPauseVotes(): void {
        this.resumeP1 = false;
        this.resumeP2 = false;
        this.rematchP1 = false;
        this.rematchP2 = false;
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
        this.pausedBy = '';
        this.accumMs = 0;
        this.clearPauseVotes();
    }

    private tick = (): void => {
        if (!this.sim) return;
        const now = performance.now();
        const rawDelta = Math.max(0, Math.min(80, now - this.lastTickAt));
        this.lastTickAt = now;
        this.accumMs = Math.min(this.accumMs + rawDelta, STEP_MS * 3);
        const wallNow = Date.now();
        let steps = 0;
        while (this.accumMs >= STEP_MS && this.sim && steps < 3) {
            this.accumMs -= STEP_MS;
            this.sim.step(STEP_MS, wallNow);
            steps++;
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
                        this.fallbackTimer = window.setInterval(this.tick, 8);
                    }
                };
                this.worker = worker;
                worker.postMessage('start');
                return;
            } catch {
                this.worker = null;
            }
        }
        this.fallbackTimer = window.setInterval(this.tick, 8);
    }
}
