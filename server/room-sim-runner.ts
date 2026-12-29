import type { GameFxEvent, GameSnapshotPayload, GuestInputPayload, OnlineGameResult } from '../shared/online-protocol';
import { ServerMatchSim, type ServerMatchConfig } from './sim/server-match-sim';

const TICK_MS = 8;
const STEP_MS = 1000 / 60;

export interface ActiveSimEntry {
    sim: ServerMatchSim;
    onSnapshot(snapshot: GameSnapshotPayload): void;
    onFx(events: GameFxEvent[]): void;
    onGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void;
}

/**
 * Ejecuta simulaciones `ServerMatchSim` activas con un único `setInterval` de 16 ms.
 * Se inicia al abrir la primera partida y se detiene automáticamente al quedar 0.
 */
export class RoomSimRunner {
    private readonly sims = new Map<string, ServerMatchSim>();
    private timer: ReturnType<typeof setInterval> | null = null;
    private lastTickAt = 0;
    private accumMs = 0;

    public startRoom(
        cfg: ServerMatchConfig,
        cbs: {
            onSnapshot(snapshot: GameSnapshotPayload): void;
            onFx(events: GameFxEvent[]): void;
            onGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void;
        }
    ): void {
        this.stopRoom(cfg.roomCode);
        const sim = new ServerMatchSim(cfg, {
            onSnapshot: cbs.onSnapshot,
            onFx: cbs.onFx,
            onGameOver: (res) => {
                this.stopRoom(cfg.roomCode);
                cbs.onGameOver(res);
            },
        });
        this.sims.set(cfg.roomCode, sim);
        this.ensureLoop();
    }

    public startForRoom(
        room: {
            code: string;
            matchType: ServerMatchConfig['matchType'];
            phase: string;
            paused: boolean;
            rematchP1: boolean;
            rematchP2: boolean;
            lastActivityAt: number;
            host: { nickname: string; peer: { send(m: import('../shared/online-protocol').ServerMessage): void } };
            guest: { nickname: string; peer: { send(m: import('../shared/online-protocol').ServerMessage): void } } | null;
        },
        skinP1: ServerMatchConfig['paddleSkinP1'],
        skinP2: ServerMatchConfig['paddleSkinP2'],
        onGameOver: (result: Omit<OnlineGameResult, 'onlineRole'>) => void
    ): void {
        if (!room.guest) return;
        this.startRoom(
            {
                roomCode: room.code,
                matchType: room.matchType,
                paddleSkinP1: skinP1,
                paddleSkinP2: skinP2,
                hostNickname: room.host.nickname,
                guestNickname: room.guest.nickname,
            },
            {
                onSnapshot: (snapshot) => {
                    const msg = { type: 'game_snapshot' as const, snapshot };
                    room.host.peer.send(msg);
                    room.guest?.peer.send(msg);
                },
                onFx: (events) => {
                    const msg = { type: 'game_fx' as const, events };
                    room.host.peer.send(msg);
                    room.guest?.peer.send(msg);
                },
                onGameOver,
            }
        );
    }

    public setInput(roomCode: string, player: 1 | 2, input: GuestInputPayload, now: number): void {
        this.sims.get(roomCode)?.setPlayerInput(player, input, now);
    }

    public setPaused(roomCode: string, paused: boolean): void {
        this.sims.get(roomCode)?.setPaused(paused);
    }

    public hasRoom(roomCode: string): boolean {
        return this.sims.has(roomCode);
    }

    public stopRoom(roomCode: string): void {
        const sim = this.sims.get(roomCode);
        if (!sim) return;
        this.sims.delete(roomCode);
        sim.destroy();
        if (this.sims.size === 0 && this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
            this.accumMs = 0;
        }
    }

    public stopAll(): void {
        for (const sim of this.sims.values()) sim.destroy();
        this.sims.clear();
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
            this.accumMs = 0;
        }
    }

    private ensureLoop(): void {
        if (this.timer !== null) return;
        this.lastTickAt = Date.now();
        this.accumMs = 0;
        this.timer = setInterval(() => {
            const now = Date.now();
            const rawDelta = Math.max(0, Math.min(80, now - this.lastTickAt));
            this.lastTickAt = now;
            this.accumMs = Math.min(this.accumMs + rawDelta, STEP_MS * 3);
            let steps = 0;
            while (this.accumMs >= STEP_MS && steps < 3) {
                this.accumMs -= STEP_MS;
                for (const sim of Array.from(this.sims.values())) {
                    sim.step(STEP_MS, now);
                }
                steps++;
            }
        }, TICK_MS);
    }
}
