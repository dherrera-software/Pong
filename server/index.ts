import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
    DEFAULT_WS_PORT,
    MAX_WS_PAYLOAD_BYTES,
    type ServerMessage,
} from '../shared/online-protocol';
import { RoomManager, type PeerHandle } from './room-manager';
import { parseClientMessage } from './validation';

const HEARTBEAT_INTERVAL_MS = 25_000;
const PRUNE_INTERVAL_MS = 60_000;
const CONTROL_WINDOW_MS = 60_000;
const CONTROL_MAX_PER_WINDOW = 25;
const STREAM_WINDOW_MS = 1_000;
const STREAM_MAX_PER_WINDOW = 160;

interface RateBucket {
    windowStart: number;
    count: number;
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

function safeSend(socket: WebSocket, msg: ServerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    try {
        socket.send(JSON.stringify(msg));
    } catch {
        // Ignorar errores de sockets que se cierran durante el envío.
    }
}

export interface OnlineServerHandle {
    httpServer: http.Server;
    wss: WebSocketServer;
    roomManager: RoomManager;
    port: number;
    close(): Promise<void>;
}

export function startOnlineServer(options: { host?: string; port?: number } = {}): Promise<OnlineServerHandle> {
    const host = options.host ?? process.env.HOST ?? '0.0.0.0';
    const requestedPort = options.port ?? Number(process.env.PORT ?? DEFAULT_WS_PORT);
    const roomManager = new RoomManager();

    const httpServer = http.createServer((req, res) => {
        if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) {
            res.writeHead(200, {
                'Content-Type': 'application/json; charset=utf-8',
                'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify({ ok: true, service: 'pong-online-server' }));
            return;
        }
        res.writeHead(404, {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
        });
        res.end('Not Found');
    });

    const wss = new WebSocketServer({
        server: httpServer,
        maxPayload: MAX_WS_PAYLOAD_BYTES,
    });

    const aliveMap = new WeakMap<WebSocket, boolean>();
    const controlBucketsByIp = new Map<string, RateBucket>();

    wss.on('connection', (socket, req) => {
        const peerId = crypto.randomUUID();
        const remoteIp = req.socket.remoteAddress ?? 'unknown';
        const peer: PeerHandle = {
            id: peerId,
            send: (msg) => safeSend(socket, msg),
        };
        const streamBucket: RateBucket = { windowStart: Date.now(), count: 0 };

        aliveMap.set(socket, true);
        socket.on('pong', () => aliveMap.set(socket, true));

        roomManager.registerPeer(peer);

        socket.on('message', (rawData, isBinary) => {
            if (isBinary) {
                peer.send({ type: 'error', code: 'INVALID_MESSAGE', message: 'Binary messages are not allowed' });
                return;
            }

            const now = Date.now();
            const parsed = parseClientMessage(rawData.toString('utf8'));
            if (!parsed.ok) {
                peer.send({ type: 'error', code: 'INVALID_MESSAGE', message: parsed.error });
                return;
            }

            const msg = parsed.data;
            const isStream = msg.type === 'player_input' || msg.type === 'guest_input' || msg.type === 'game_snapshot' || msg.type === 'game_fx' || msg.type === 'rtc_signal';

            if (isStream) {
                if (!allowRate(streamBucket, now, STREAM_WINDOW_MS, STREAM_MAX_PER_WINDOW)) return;
            } else if (msg.type === 'create_room' || msg.type === 'join_room') {
                let bucket = controlBucketsByIp.get(remoteIp);
                if (!bucket) {
                    bucket = { windowStart: now, count: 0 };
                    controlBucketsByIp.set(remoteIp, bucket);
                }
                if (!allowRate(bucket, now, CONTROL_WINDOW_MS, CONTROL_MAX_PER_WINDOW)) {
                    peer.send({ type: 'error', code: 'RATE_LIMITED', message: 'Too many requests, wait a moment' });
                    return;
                }
            }

            switch (msg.type) {
                case 'list_rooms':
                    roomManager.sendRoomsList(peer);
                    break;
                case 'create_room':
                    roomManager.createRoom(peer, msg, now);
                    break;
                case 'join_room':
                    roomManager.requestJoin(peer, msg, now);
                    break;
                case 'cancel_join':
                    roomManager.cancelJoin(peer, now);
                    break;
                case 'approve_guest':
                    roomManager.approveGuest(peer, msg.accept, now);
                    break;
                case 'paddle_cursor':
                    roomManager.setPaddleCursor(peer, msg.skinIndex, now);
                    break;
                case 'paddle_ready':
                    roomManager.setPaddleReady(peer, msg.ready, now);
                    break;
                case 'player_input':
                    roomManager.handlePlayerInput(peer, msg.input, now);
                    break;
                case 'guest_input':
                    roomManager.relayGuestInput(peer, msg.input, now);
                    break;
                case 'game_snapshot':
                    roomManager.relayGameSnapshot(peer, msg.snapshot, now);
                    break;
                case 'game_fx':
                    roomManager.relayGameFx(peer, msg.events, now);
                    break;
                case 'pause_toggle':
                    roomManager.handlePauseToggle(peer, msg.paused, now);
                    break;
                case 'game_over':
                    roomManager.handleGameOver(peer, msg.result, now);
                    break;
                case 'rtc_signal':
                    roomManager.relayRtcSignal(peer, msg.signal, now);
                    break;
                case 'rtc_ready':
                    roomManager.setRtcReady(peer, msg.ready, now);
                    break;
                case 'p2p_game_over':
                    roomManager.handleP2pGameOver(peer, msg.result, now);
                    break;
                case 'p2p_rematch':
                    roomManager.handleP2pRematch(peer, now);
                    break;
                case 'rematch_vote':
                    roomManager.handleRematchVote(peer, msg.action, now);
                    break;
                case 'leave_room':
                    roomManager.leaveRoom(peer, now);
                    break;
                case 'ping':
                    roomManager.touchPeer(peer, now);
                    peer.send({ type: 'pong' });
                    break;
            }
        });

        socket.on('close', () => {
            roomManager.handleDisconnect(peer);
        });

        socket.on('error', () => {
            roomManager.handleDisconnect(peer);
        });
    });

    const heartbeatTimer = setInterval(() => {
        for (const socket of wss.clients) {
            if (aliveMap.get(socket) === false) {
                socket.terminate();
                continue;
            }
            aliveMap.set(socket, false);
            socket.ping();
        }
    }, HEARTBEAT_INTERVAL_MS);

    const pruneTimer = setInterval(() => {
        roomManager.pruneIdleRooms();
        const now = Date.now();
        for (const [ip, bucket] of controlBucketsByIp.entries()) {
            if (now - bucket.windowStart > CONTROL_WINDOW_MS * 2) {
                controlBucketsByIp.delete(ip);
            }
        }
    }, PRUNE_INTERVAL_MS);

    return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(requestedPort, host, () => {
            const addr = httpServer.address();
            const port = typeof addr === 'object' && addr ? addr.port : requestedPort;
            resolve({
                httpServer,
                wss,
                roomManager,
                port,
                close: () =>
                    new Promise<void>((resClose) => {
                        clearInterval(heartbeatTimer);
                        clearInterval(pruneTimer);
                        roomManager.shutdown();
                        for (const client of wss.clients) client.terminate();
                        wss.close(() => httpServer.close(() => resClose()));
                    }),
            });
        });
    });
}

function getLanUrls(port: number): string[] {
    const urls: string[] = [];
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
        if (!entries) continue;
        for (const net of entries) {
            if (net.family === 'IPv4' && !net.internal) {
                urls.push(`ws://${net.address}:${port}`);
            }
        }
    }
    return urls;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
    startOnlineServer()
        .then((handle) => {
            console.log(`[Pong Online] Servidor WebSocket listo en ws://localhost:${handle.port}`);
            for (const url of getLanUrls(handle.port)) {
                console.log(`[Pong Online] LAN: ${url}`);
            }
            const shutdown = () => {
                void handle.close().then(() => process.exit(0));
            };
            process.on('SIGINT', shutdown);
            process.on('SIGTERM', shutdown);
        })
        .catch((err) => {
            console.error('[Pong Online] Error al iniciar:', err);
            process.exit(1);
        });
}
