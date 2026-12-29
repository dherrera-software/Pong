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
    type OnlineTransport,
    type PauseStatePayload,
    type PublicRoomSummary,
    type RematchAction,
    type RoomStatePayload,
    type RoomVisibility,
    type ServerMessage,
} from '../../../shared/online-protocol';
import { P2pHostSim } from './p2p-host-sim';
import { P2pTransport, type P2pDataMessage } from './p2p-transport';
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
    private activeTransport: OnlineTransport = 'server';
    private p2pSessionKey = '';
    private p2pRetryTimer: number | null = null;
    private readonly p2p: P2pTransport;
    private readonly p2pSim: P2pHostSim;
    private state: OnlineClientState;
    private readonly stateListeners = new Set<StateListener>();
    private readonly messageListeners = new Set<MessageListener>();

    constructor() {
        const saved = loadOnlineSettings();
        this.state = {
            connected: false, connecting: false, serverUrl: saved.serverUrl, nickname: saved.nickname,
            role: null, room: null, pendingJoin: null, publicRooms: [], lastError: null, lastNotice: null,
        };
        this.p2p = new P2pTransport({
            sendSignal: (signal) => { this.send({ type: 'rtc_signal', signal }); },
            onReadyChange: (ready) => { this.send({ type: 'rtc_ready', ready }); },
            onMessage: (msg) => this.handleP2pMessage(msg),
            onDrop: () => {
                this.send({ type: 'rtc_ready', ready: false });
                const r = this.state.room; const role = this.state.role;
                if (r && role && (r.phase === 'paddle_select' || r.phase === 'game_over') && this.p2pRetryTimer === null) {
                    this.p2pSessionKey = '';
                    this.p2pRetryTimer = window.setTimeout(() => { this.p2pRetryTimer = null; if (this.state.room && this.state.role) this.syncP2pSession(this.state.room, this.state.role); }, 1500);
                }
            },
        });
        this.p2pSim = new P2pHostSim({
            onLocalSnapshot: (snapshot) => this.dispatchMessage({ type: 'game_snapshot', snapshot }),
            onLocalFx: (events) => this.dispatchMessage({ type: 'game_fx', events }),
            onLocalPause: (state) => this.dispatchMessage({ type: 'pause_state', state }),
            onSendState: (msg) => { this.p2p.sendState(msg); },
            onSendEvent: (msg) => { this.p2p.sendEvent(msg); },
            onPauseRematch: () => { this.send({ type: 'p2p_rematch' }); },
            onGameOver: (result) => { this.send({ type: 'p2p_game_over', result }); },
        });
    }

    public getActiveTransport(): OnlineTransport { return this.activeTransport; }
    public getState(): OnlineClientState { return { ...this.state }; }
    public isConnected(): boolean { return this.state.connected && this.ws?.readyState === WebSocket.OPEN; }
    public getRttMs(): number {
        if (this.activeTransport === 'p2p') return this.state.role === 'host' ? 0 : this.p2p.getRttMs();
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
        this.teardownP2p();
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
        if (this.activeTransport === 'p2p') {
            if (this.state.role === 'host' && this.p2pSim.isRunning()) { this.p2pSim.setInput(1, input); return; }
            if (this.state.role === 'guest' && this.p2p.isReady()) { this.p2p.sendState({ type: 'player_input', input }); return; }
        }
        this.send({ type: 'player_input', input });
    }

    public sendGuestInput(input: GuestInputPayload): void { this.send({ type: 'guest_input', input }); }
    public sendGameSnapshot(snapshot: GameSnapshotPayload): void { this.send({ type: 'game_snapshot', snapshot }); }
    public sendGameFx(events: GameFxEvent[]): void { if (events.length > 0) this.send({ type: 'game_fx', events }); }

    public sendPauseToggle(paused: boolean): void {
        if (this.activeTransport === 'p2p') {
            if (this.state.role === 'host' && this.p2pSim.isRunning()) { this.p2pSim.togglePause(1, paused); return; }
            if (this.state.role === 'guest' && this.p2p.isReady()) { this.p2p.sendEvent({ type: 'pause_toggle', paused }); return; }
        }
        this.send({ type: 'pause_toggle', paused });
    }

    public sendPauseRematch(): void {
        if (this.activeTransport === 'p2p') {
            if (this.state.role === 'host' && this.p2pSim.isRunning()) { this.p2pSim.votePauseRematch(1); return; }
            if (this.state.role === 'guest' && this.p2p.isReady()) { this.p2p.sendEvent({ type: 'pause_rematch' }); return; }
        }
        this.send({ type: 'rematch_vote', action: 'rematch' });
    }

    public sendGameOver(result: Omit<OnlineGameResult, 'onlineRole'>): void { this.send({ type: 'game_over', result }); }
    public sendRematchVote(action: RematchAction): void { this.send({ type: 'rematch_vote', action }); }

    public leaveRoom(): void {
        this.teardownP2p();
        this.send({ type: 'leave_room' });
        this.state.room = null;
        this.state.role = null;
        this.state.pendingJoin = null;
        this.emitState();
    }

    private teardownP2p(): void {
        if (this.p2pRetryTimer !== null) { window.clearTimeout(this.p2pRetryTimer); this.p2pRetryTimer = null; }
        this.p2pSim.stop();
        this.p2p.close(false);
        this.p2pSessionKey = '';
        this.activeTransport = 'server';
    }

    private syncP2pSession(room: RoomStatePayload, role: OnlineRole): void {
        const hasGuest = Boolean(room.guestNickname);
        const keepPhase = room.phase === 'paddle_select' || room.phase === 'playing' || room.phase === 'game_over';
        if (!hasGuest || !keepPhase) { this.teardownP2p(); return; }
        const key = `${room.code}:${room.guestNickname}`;
        if (this.p2pSessionKey === key) return;
        this.p2pSessionKey = key;
        void this.p2p.start(role);
    }

    private handleP2pMessage(msg: P2pDataMessage): void {
        if (msg.type === 'player_input') { this.p2pSim.setInput(2, msg.input); return; }
        if (msg.type === 'pause_toggle') { this.p2pSim.togglePause(2, msg.paused); return; }
        if (msg.type === 'pause_rematch') { this.p2pSim.votePauseRematch(2); return; }
        if (msg.type === 'game_snapshot' || msg.type === 'game_fx' || msg.type === 'pause_state') {
            this.dispatchMessage(msg);
        }
    }

    private dispatchMessage(msg: ServerMessage): void {
        for (const listener of this.messageListeners) listener(msg);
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
        if (msg.type === 'rtc_signal') {
            void this.p2p.handleSignal(msg.signal);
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
                this.syncP2pSession(msg.room, msg.role);
                this.emitState();
                break;
            case 'match_start':
                this.activeTransport = msg.settings.transport ?? 'server';
                if (this.activeTransport === 'p2p' && msg.settings.onlineRole === 'host') {
                    this.p2pSim.start(msg.settings);
                } else {
                    this.p2pSim.stop();
                }
                break;
            case 'game_over':
                this.p2pSim.stop();
                break;
            case 'join_pending':
                this.state.pendingJoin = { code: msg.code, roomName: msg.roomName, hostNickname: msg.hostNickname };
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
                this.teardownP2p();
                this.state.room = null;
                this.state.role = null;
                this.state.pendingJoin = null;
                this.state.lastNotice = msg.reason;
                this.emitState();
                break;
            case 'peer_disconnected':
                this.teardownP2p();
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
        this.dispatchMessage(msg);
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
