import { MAX_WS_PAYLOAD_BYTES, type ServerMessage } from '../../shared/online-protocol';
import { RoomManager, type PeerHandle } from '../room-manager';
import { parseClientMessage } from '../validation';

const CONTROL_WINDOW_MS = 60_000;
const CONTROL_MAX_PER_WINDOW = 25;
const STREAM_WINDOW_MS = 1_000;
const STREAM_MAX_PER_WINDOW = 160;
const PRUNE_INTERVAL_MS = 60_000;
const LOBBY_OBJECT_NAME = 'global-lobby-sam-v4';

interface RateBucket {
    windowStart: number;
    count: number;
}

interface CfWebSocket extends WebSocket {
    accept(): void;
}

declare const WebSocketPair: {
    new (): { 0: WebSocket; 1: CfWebSocket };
};

interface DurableObjectStubLike {
    fetch(request: Request): Promise<Response>;
}

interface DurableObjectNamespaceLike {
    idFromName(name: string): unknown;
    get(id: unknown, options?: { locationHint?: string }): DurableObjectStubLike;
}

export interface Env {
    LOBBY_HUB: DurableObjectNamespaceLike;
}

function allowRate(bucket: RateBucket, now: number, windowMs: number, max: number): boolean {
    if (now - bucket.windowStart >= windowMs) {
        bucket.windowStart = now;
        bucket.count = 1;
        return true;
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
}

function safeSend(socket: CfWebSocket, msg: ServerMessage): void {
    try {
        socket.send(JSON.stringify(msg));
    } catch {
        // Ignore sockets closed during send.
    }
}

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

function textResponse(body: string, status: number): Response {
    return new Response(body, {
        status,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

export class PongLobbyHub {
    private readonly roomManager = new RoomManager();
    private readonly controlBucketsByIp = new Map<string, RateBucket>();
    private readonly encoder = new TextEncoder();
    private lastPruneAt = Date.now();

    constructor(_state: unknown, _env: Env) {}

    async fetch(request: Request): Promise<Response> {
        const upgrade = request.headers.get('Upgrade') ?? '';
        if (request.method !== 'GET' || upgrade.toLowerCase() !== 'websocket') {
            return textResponse('Expected WebSocket Upgrade', 426);
        }

        const pair = new WebSocketPair();
        const client = pair[0];
        const server = pair[1];
        server.accept();

        const peerId = globalThis.crypto.randomUUID();
        const remoteIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
        const peer: PeerHandle = {
            id: peerId,
            send: (msg) => safeSend(server, msg),
        };
        const streamBucket: RateBucket = { windowStart: Date.now(), count: 0 };

        this.maybePrune(Date.now());
        this.roomManager.registerPeer(peer);

        let closed = false;
        const disconnect = () => {
            if (closed) return;
            closed = true;
            this.roomManager.handleDisconnect(peer);
        };

        server.addEventListener('message', (event: MessageEvent) => {
            if (typeof event.data !== 'string') {
                peer.send({ type: 'error', code: 'INVALID_MESSAGE', message: 'Binary messages are not allowed' });
                return;
            }
            if (this.encoder.encode(event.data).byteLength > MAX_WS_PAYLOAD_BYTES) {
                peer.send({ type: 'error', code: 'INVALID_MESSAGE', message: 'Message payload too large' });
                return;
            }

            const now = Date.now();
            this.maybePrune(now);

            const parsed = parseClientMessage(event.data);
            if (!parsed.ok) {
                peer.send({ type: 'error', code: 'INVALID_MESSAGE', message: parsed.error });
                return;
            }

            const msg = parsed.data;
            const isStream = msg.type === 'player_input' || msg.type === 'guest_input' || msg.type === 'game_snapshot' || msg.type === 'game_fx' || msg.type === 'rtc_signal';
            if (isStream) {
                if (!allowRate(streamBucket, now, STREAM_WINDOW_MS, STREAM_MAX_PER_WINDOW)) return;
            } else if (msg.type === 'create_room' || msg.type === 'join_room') {
                let bucket = this.controlBucketsByIp.get(remoteIp);
                if (!bucket) {
                    bucket = { windowStart: now, count: 0 };
                    this.controlBucketsByIp.set(remoteIp, bucket);
                }
                if (!allowRate(bucket, now, CONTROL_WINDOW_MS, CONTROL_MAX_PER_WINDOW)) {
                    peer.send({ type: 'error', code: 'RATE_LIMITED', message: 'Too many requests, wait a moment' });
                    return;
                }
            }

            switch (msg.type) {
                case 'list_rooms':
                    this.roomManager.sendRoomsList(peer);
                    break;
                case 'create_room':
                    this.roomManager.createRoom(peer, msg, now);
                    break;
                case 'join_room':
                    this.roomManager.requestJoin(peer, msg, now);
                    break;
                case 'cancel_join':
                    this.roomManager.cancelJoin(peer, now);
                    break;
                case 'approve_guest':
                    this.roomManager.approveGuest(peer, msg.accept, now);
                    break;
                case 'paddle_cursor':
                    this.roomManager.setPaddleCursor(peer, msg.skinIndex, now);
                    break;
                case 'paddle_ready':
                    this.roomManager.setPaddleReady(peer, msg.ready, now);
                    break;
                case 'player_input':
                    this.roomManager.handlePlayerInput(peer, msg.input, now);
                    break;
                case 'guest_input':
                    this.roomManager.relayGuestInput(peer, msg.input, now);
                    break;
                case 'game_snapshot':
                    this.roomManager.relayGameSnapshot(peer, msg.snapshot, now);
                    break;
                case 'game_fx':
                    this.roomManager.relayGameFx(peer, msg.events, now);
                    break;
                case 'pause_toggle':
                    this.roomManager.handlePauseToggle(peer, msg.paused, now);
                    break;
                case 'game_over':
                    this.roomManager.handleGameOver(peer, msg.result, now);
                    break;
                case 'rtc_signal':
                    this.roomManager.relayRtcSignal(peer, msg.signal, now);
                    break;
                case 'rtc_ready':
                    this.roomManager.setRtcReady(peer, msg.ready, now);
                    break;
                case 'p2p_game_over':
                    this.roomManager.handleP2pGameOver(peer, msg.result, now);
                    break;
                case 'p2p_rematch':
                    this.roomManager.handleP2pRematch(peer, now);
                    break;
                case 'rematch_vote':
                    this.roomManager.handleRematchVote(peer, msg.action, now);
                    break;
                case 'leave_room':
                    this.roomManager.leaveRoom(peer, now);
                    break;
                case 'ping':
                    this.roomManager.touchPeer(peer, now);
                    peer.send({ type: 'pong' });
                    break;
            }
        });

        server.addEventListener('close', disconnect);
        server.addEventListener('error', disconnect);

        return new Response(null, { status: 101, webSocket: client } as ResponseInit);
    }

    private maybePrune(now: number): void {
        if (now - this.lastPruneAt < PRUNE_INTERVAL_MS) return;
        this.lastPruneAt = now;
        this.roomManager.pruneIdleRooms(now);
        for (const [ip, bucket] of this.controlBucketsByIp.entries()) {
            if (now - bucket.windowStart > CONTROL_WINDOW_MS * 2) {
                this.controlBucketsByIp.delete(ip);
            }
        }
    }
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        const upgrade = request.headers.get('Upgrade') ?? '';

        if (request.method === 'GET' && upgrade.toLowerCase() === 'websocket') {
            const id = env.LOBBY_HUB.idFromName(LOBBY_OBJECT_NAME);
            return env.LOBBY_HUB.get(id, { locationHint: 'sam' }).fetch(request);
        }

        if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/')) {
            return jsonResponse({ ok: true, service: 'pong-online-worker' });
        }

        return textResponse('Not Found', 404);
    },
};
