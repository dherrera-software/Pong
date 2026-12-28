import {
    ONLINE_PROTOCOL_VERSION,
    type ClientMessage,
    type GameFxEvent,
    type GameSnapshotPayload,
    type GuestInputPayload,
    type OnlineGameResult,
    type OnlineMatchSettings,
    type OnlineMatchType,
    type OnlineRole,
    type PauseStatePayload,
    type PublicRoomSummary,
    type RematchAction,
    type RoomStatePayload,
    type RoomVisibility,
    type ServerMessage,
} from '../../../shared/online-protocol';
import { isValidWsUrl, loadOnlineSettings, sanitizeNickname, saveOnlineSettings } from './settings';

export interface OnlinePendingJoin {
    code: string;
    roomName: string;
    hostNickname: string;
}

export interface OnlineClientState {
    connected: boolean;
    connecting: boolean;
    serverUrl: string;
    nickname: string;
    role: OnlineRole | null;
    room: RoomStatePayload | null;
    pendingJoin: OnlinePendingJoin | null;
    publicRooms: PublicRoomSummary[];
    lastError: string | null;
    lastNotice: string | null;
}

type StateListener = (state: OnlineClientState) => void;
type MessageListener = (msg: ServerMessage) => void;

const KEEPALIVE_INTERVAL_MS = 25_000;
const MATCH_PING_INTERVAL_MS = 3_000;

function isLocalWsUrl(url: string): boolean {
    try {
        const parsed = new URL(url.trim());
        return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    } catch {
        return false;
    }
}

export class OnlineClient {
    private ws: WebSocket | null = null;
    private keepaliveTimer: number | null = null;
    private lastPingAt = 0;
    private rttMs = 0;
    private hasRttSample = false;
    private state: OnlineClientState;
    private readonly stateListeners = new Set<StateListener>();
    private readonly messageListeners = new Set<MessageListener>();

    constructor() {
        const saved = loadOnlineSettings();
        this.state = {
            connected: false,
            connecting: false,
            serverUrl: saved.serverUrl,
            nickname: saved.nickname,
            role: null,
            room: null,
            pendingJoin: null,
            publicRooms: [],
            lastError: null,
            lastNotice: null,
        };
    }

    public getState(): OnlineClientState {
        return { ...this.state };
    }

    public isConnected(): boolean {
        return this.state.connected && this.ws?.readyState === WebSocket.OPEN;
    }

    public getRttMs(): number {
        return this.rttMs;
    }

    public subscribe(listener: StateListener): () => void {
        this.stateListeners.add(listener);
        listener(this.getState());
        return () => this.stateListeners.delete(listener);
    }

    public onMessage(listener: MessageListener): () => void {
        this.messageListeners.add(listener);
        return () => this.messageListeners.delete(listener);
    }

    public setNickname(raw: string): void {
        const nickname = sanitizeNickname(raw);
        this.state.nickname = nickname;
        saveOnlineSettings({ nickname, serverUrl: this.state.serverUrl });
        this.emitState();
    }

    public setServerUrl(raw: string): boolean {
        const trimmed = raw.trim();
        if (!isValidWsUrl(trimmed)) {
            this.state.lastError = 'Invalid WebSocket URL (use ws:// or wss://)';
            this.emitState();
            return false;
        }
        this.state.serverUrl = trimmed;
        this.state.lastError = null;
        saveOnlineSettings({ nickname: this.state.nickname, serverUrl: trimmed });
        this.emitState();
        return true;
    }

    public clearFeedback(): void {
        this.state.lastError = null;
        this.state.lastNotice = null;
        this.emitState();
    }

    public connect(overrideUrl?: string): void {
        if (overrideUrl !== undefined) {
            if (!this.setServerUrl(overrideUrl)) return;
        }

        const url = this.state.serverUrl;
        if (!isValidWsUrl(url)) {
            this.state.lastError = 'Invalid WebSocket URL';
            this.emitState();
            return;
        }

        this.disconnect(false);
        this.state.connecting = true;
        this.state.connected = false;
        this.state.lastError = null;
        this.emitState();

        let socket: WebSocket;
        try {
            socket = new WebSocket(url);
        } catch {
            this.state.connecting = false;
            this.state.lastError = 'Could not open WebSocket connection';
            this.emitState();
            return;
        }

        this.ws = socket;

        socket.addEventListener('open', () => {
            if (this.ws !== socket) return;
            this.state.connecting = false;
            this.state.connected = true;
            this.state.lastError = null;
            this.startKeepalive();
            this.emitState();
            this.send({ type: 'list_rooms' });
        });

        socket.addEventListener('message', (event) => {
            if (this.ws !== socket || typeof event.data !== 'string') return;
            let msg: ServerMessage;
            try {
                msg = JSON.parse(event.data) as ServerMessage;
            } catch {
                return;
            }
            this.handleServerMessage(msg);
        });

        socket.addEventListener('close', () => {
            if (this.ws !== socket) return;
            this.stopKeepalive();
            const wasConnected = this.state.connected;
            this.ws = null;
            this.state.connected = false;
            this.state.connecting = false;
            this.state.role = null;
            this.state.room = null;
            this.state.pendingJoin = null;
            this.state.publicRooms = [];
            this.state.lastError = wasConnected
                ? 'Disconnected from server'
                : (isLocalWsUrl(url)
                    ? 'Could not reach local server (run pnpm dev:server or check SERVER URL)'
                    : 'Could not reach online server (check SERVER URL or try again later)');
            this.emitState();
        });

        socket.addEventListener('error', () => {
            if (this.ws !== socket) return;
            this.state.lastError = isLocalWsUrl(url)
                ? 'Could not reach local server (run pnpm dev:server or check SERVER URL)'
                : 'Could not reach online server (check SERVER URL or try again later)';
            this.emitState();
        });
    }

    private startKeepalive(): void {
        this.stopKeepalive();
        let lastSentPingAt = 0;
        const sendPing = () => {
            if (!this.isConnected()) return;
            const now = performance.now();
            this.lastPingAt = now;
            lastSentPingAt = now;
            this.send({ type: 'ping' });
        };
        sendPing();
        this.keepaliveTimer = window.setInterval(() => {
            const interval = this.state.room ? MATCH_PING_INTERVAL_MS : KEEPALIVE_INTERVAL_MS;
            if (performance.now() - lastSentPingAt >= interval) {
                sendPing();
            }
        }, 1_000);
    }

    private stopKeepalive(): void {
        if (this.keepaliveTimer !== null) {
            window.clearInterval(this.keepaliveTimer);
            this.keepaliveTimer = null;
        }
        this.lastPingAt = 0;
        this.rttMs = 0;
        this.hasRttSample = false;
    }

    public disconnect(emit = true): void {
        this.stopKeepalive();
        if (this.ws) {
            const old = this.ws;
            this.ws = null;
            try {
                old.close();
            } catch {
                // Ignorar errores al cerrar.
            }
        }
        this.state.connected = false;
        this.state.connecting = false;
        this.state.role = null;
        this.state.room = null;
        this.state.pendingJoin = null;
        this.state.publicRooms = [];
        if (emit) this.emitState();
    }

    public send(msg: ClientMessage): boolean {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
        try {
            this.ws.send(JSON.stringify(msg));
            return true;
        } catch {
            return false;
        }
    }

    public listRooms(): void {
        this.send({ type: 'list_rooms' });
    }

    public createRoom(roomName: string, visibility: RoomVisibility, matchType: OnlineMatchType): boolean {
        this.state.lastError = null;
        this.state.lastNotice = null;
        return this.send({
            type: 'create_room',
            nickname: this.state.nickname,
            roomName,
            visibility,
            matchType,
            protocolVersion: ONLINE_PROTOCOL_VERSION,
        });
    }

    public joinRoom(code: string): boolean {
        this.state.lastError = null;
        this.state.lastNotice = null;
        return this.send({
            type: 'join_room',
            nickname: this.state.nickname,
            code: code.trim().toUpperCase(),
            protocolVersion: ONLINE_PROTOCOL_VERSION,
        });
    }

    public cancelJoin(): void {
        this.send({ type: 'cancel_join' });
        this.state.pendingJoin = null;
        this.emitState();
    }

    public approveGuest(accept: boolean): void {
        this.send({ type: 'approve_guest', accept });
    }

    public setPaddleCursor(skinIndex: number): void {
        this.send({ type: 'paddle_cursor', skinIndex });
    }

    public setPaddleReady(ready: boolean): void {
        this.send({ type: 'paddle_ready', ready });
    }

    public sendPlayerInput(input: GuestInputPayload): void {
        this.send({ type: 'player_input', input });
    }

    public sendGuestInput(input: GuestInputPayload): void {
        this.send({ type: 'guest_input', input });
    }

    public sendGameSnapshot(snapshot: GameSnapshotPayload): void {
        this.send({ type: 'game_snapshot', snapshot });
    }

    public sendGameFx(events: GameFxEvent[]): void {
        if (events.length === 0) return;
        this.send({ type: 'game_fx', events });
    }

    public sendPauseToggle(paused: boolean): void {
        this.send({ type: 'pause_toggle', paused });
    }

    public sendGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void {
        this.send({ type: 'game_over', result });
    }

    public sendRematchVote(action: RematchAction): void {
        this.send({ type: 'rematch_vote', action });
    }

    public leaveRoom(): void {
        this.send({ type: 'leave_room' });
        this.state.room = null;
        this.state.role = null;
        this.state.pendingJoin = null;
        this.emitState();
    }

    private handleServerMessage(msg: ServerMessage): void {
        if (msg.type === 'pong') {
            if (this.lastPingAt > 0) {
                const sample = Math.max(0, Math.min(300, performance.now() - this.lastPingAt));
                this.rttMs = this.hasRttSample ? (this.rttMs * 0.7 + sample * 0.3) : sample;
                this.hasRttSample = true;
            }
            return;
        }
        switch (msg.type) {
            case 'rooms_list':
                this.state.publicRooms = msg.rooms;
                this.emitState();
                break;
            case 'room_state':
                this.state.room = msg.room;
                this.state.role = msg.role;
                this.state.pendingJoin = null;
                this.state.lastError = null;
                this.emitState();
                break;
            case 'join_pending':
                this.state.pendingJoin = {
                    code: msg.code,
                    roomName: msg.roomName,
                    hostNickname: msg.hostNickname,
                };
                this.state.lastError = null;
                this.state.lastNotice = null;
                this.emitState();
                break;
            case 'join_rejected':
                this.state.pendingJoin = null;
                this.state.lastError = msg.reason || 'Host rejected your request';
                this.emitState();
                break;
            case 'room_closed':
                this.state.room = null;
                this.state.role = null;
                this.state.pendingJoin = null;
                this.state.lastNotice = msg.reason;
                this.emitState();
                break;
            case 'peer_disconnected':
                this.state.lastNotice = `${msg.nickname} disconnected`;
                this.emitState();
                break;
            case 'error':
                console.warn('[OnlineClient] server error:', msg.code, msg.message);
                this.state.lastError = msg.message;
                this.emitState();
                break;
            default:
                break;
        }

        for (const listener of this.messageListeners) {
            listener(msg);
        }
    }

    private emitState(): void {
        const snapshot = this.getState();
        for (const listener of this.stateListeners) {
            listener(snapshot);
        }
    }
}

export type {
    OnlineMatchSettings,
    OnlineGameResult,
    PauseStatePayload,
    GameSnapshotPayload,
    GameFxEvent,
    GuestInputPayload,
    RoomStatePayload,
    PublicRoomSummary,
    ServerMessage,
};

export const onlineClient = new OnlineClient();
