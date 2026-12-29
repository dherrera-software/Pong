import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { ONLINE_PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_REGEX } from '../shared/online-protocol';
import { RoomManager } from '../server/room-manager';
import { parseClientMessage } from '../server/validation';
import { startOnlineServer } from '../server/index';

function createFakePeer(id) {
    const messages = [];
    return {
        id,
        messages,
        send(msg) {
            messages.push(msg);
        },
        last(type) {
            for (let i = messages.length - 1; i >= 0; i--) {
                if (messages[i].type === type) return messages[i];
            }
            return null;
        },
    };
}

test('RoomManager creates public/private rooms with unique 6-char uppercase codes without ambiguous chars', () => {
    const rm = new RoomManager();
    const host1 = createFakePeer('h1');
    const host2 = createFakePeer('h2');
    rm.registerPeer(host1);
    rm.registerPeer(host2);

    rm.createRoom(host1, { nickname: 'Alice', roomName: 'Neon Room', visibility: 'public', matchType: 'classic', protocolVersion: ONLINE_PROTOCOL_VERSION });
    rm.createRoom(host2, { nickname: 'Bob', roomName: 'Secret Room', visibility: 'private', matchType: 'tennis', protocolVersion: ONLINE_PROTOCOL_VERSION });

    const r1 = host1.last('room_state').room;
    const r2 = host2.last('room_state').room;

    assert.match(r1.code, ROOM_CODE_REGEX);
    assert.match(r2.code, ROOM_CODE_REGEX);
    assert.notEqual(r1.code, r2.code);
    for (const ch of r1.code + r2.code) {
        assert.ok(ROOM_CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
    }

    const pub = rm.getPublicRooms();
    assert.equal(pub.length, 1);
    assert.equal(pub[0].code, r1.code);
    assert.equal(pub[0].name, 'Neon Room');
    assert.equal(pub[0].status, 'open');
});

test('RoomManager enforces host approval, ROOM_BUSY, rejection, and paddle conflict prevention', () => {
    const rm = new RoomManager();
    const host = createFakePeer('host');
    const guest1 = createFakePeer('g1');
    const guest2 = createFakePeer('g2');
    rm.registerPeer(host);
    rm.registerPeer(guest1);
    rm.registerPeer(guest2);

    // Outdated or missing protocolVersion is rejected
    rm.createRoom(guest1, { nickname: 'Old', roomName: 'Legacy', visibility: 'public', matchType: 'classic' });
    assert.equal(guest1.last('error').code, 'INVALID_STATE');
    assert.match(guest1.last('error').message, /reload/i);

    rm.createRoom(host, { nickname: 'Host', roomName: 'Arena', visibility: 'private', matchType: 'best_of_3', protocolVersion: ONLINE_PROTOCOL_VERSION });
    const code = host.last('room_state').room.code;

    // Outdated join is also rejected
    rm.requestJoin(guest1, { nickname: 'OldG', code, protocolVersion: 1 });
    assert.equal(guest1.last('error').code, 'INVALID_STATE');
    assert.match(guest1.last('error').message, /reload/i);

    rm.requestJoin(guest1, { nickname: 'Rival1', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
    assert.equal(host.last('room_state').room.phase, 'pending_approval');
    assert.equal(host.last('room_state').room.pendingGuestNickname, 'Rival1');
    assert.equal(guest1.last('join_pending').code, code);

    // Second challenger gets ROOM_BUSY while request is pending
    rm.requestJoin(guest2, { nickname: 'Rival2', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
    assert.equal(guest2.last('error').code, 'ROOM_BUSY');

    // Host rejects Rival1 -> room returns to waiting
    rm.approveGuest(host, false);
    assert.equal(guest1.last('join_rejected').code, code);
    assert.equal(host.last('room_state').room.phase, 'waiting');

    // Rival2 can now join and be accepted -> paddle_select
    rm.requestJoin(guest2, { nickname: 'Rival2', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
    rm.approveGuest(host, true);
    assert.equal(host.last('room_state').room.phase, 'paddle_select');
    assert.equal(guest2.last('room_state').room.phase, 'paddle_select');

    // Same paddle conflict blocked when both try to confirm index 3
    rm.setPaddleCursor(host, 3);
    rm.setPaddleCursor(guest2, 3);
    rm.setPaddleReady(host, true);
    rm.setPaddleReady(guest2, true);
    assert.equal(guest2.last('error').code, 'SAME_PADDLE');

    // Distinct paddles start match -> missing rtc_ready automatically falls back to 'server'
    rm.setPaddleCursor(guest2, 4);
    rm.setPaddleReady(guest2, true);
    assert.equal(host.last('match_start').settings.onlineRole, 'host');
    assert.equal(host.last('match_start').settings.transport, 'server');
    assert.equal(guest2.last('match_start').settings.onlineRole, 'guest');
    assert.equal(guest2.last('match_start').settings.transport, 'server');
    assert.equal(host.last('match_start').settings.guestNickname, 'Rival2');
    rm.shutdown();
});

test('RoomManager relays rtc_signal, selects P2P when both ready, and restricts p2p_game_over to host in P2P mode', () => {
    const rm = new RoomManager();
    const host = createFakePeer('h_p2p');
    const guest = createFakePeer('g_p2p');
    rm.registerPeer(host);
    rm.registerPeer(guest);

    rm.createRoom(host, { nickname: 'H', roomName: 'P2P Arena', visibility: 'private', matchType: 'classic', protocolVersion: ONLINE_PROTOCOL_VERSION });
    const code = host.last('room_state').room.code;
    rm.requestJoin(guest, { nickname: 'G', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
    rm.approveGuest(host, true);

    rm.relayRtcSignal(host, { kind: 'offer', sdp: 'v=0 offer' });
    assert.equal(guest.last('rtc_signal').signal.kind, 'offer');
    rm.relayRtcSignal(guest, { kind: 'answer', sdp: 'v=0 answer' });
    assert.equal(host.last('rtc_signal').signal.kind, 'answer');

    // Both click Ready while WebRTC is still negotiating -> RoomManager waits briefly instead of falling back to server
    rm.setPaddleReady(host, true);
    rm.setPaddleReady(guest, true);
    assert.equal(host.last('match_start'), null);
    rm.setRtcReady(host, true);
    assert.equal(host.last('match_start'), null);
    rm.setRtcReady(guest, true);
    assert.equal(host.last('match_start').settings.transport, 'p2p');
    assert.equal(guest.last('match_start').settings.transport, 'p2p');

    const res = {
        mode: 'online', matchType: 'classic', paddleSkinP1: 'brown', paddleSkinP2: 'yellow',
        hostNickname: 'H', guestNickname: 'G', roomCode: code,
        player1Score: 3, player2Score: 1, winner: 1, suddenDeath: false,
    };
    // Guest cannot close P2P match or trigger p2p_rematch
    rm.handleP2pGameOver(guest, res);
    assert.equal(host.last('game_over'), null);
    host.messages.length = 0;
    guest.messages.length = 0;
    rm.handleP2pRematch(guest);
    assert.equal(host.last('match_start'), null);
    // Host triggers p2p_rematch -> both receive fresh match_start with p2p transport
    rm.handleP2pRematch(host);
    assert.equal(host.last('match_start').settings.transport, 'p2p');
    assert.equal(guest.last('match_start').settings.transport, 'p2p');
    // Host closes P2P match -> both receive game_over with role
    rm.handleP2pGameOver(host, res);
    assert.equal(host.last('game_over').result.onlineRole, 'host');
    assert.equal(guest.last('game_over').result.onlineRole, 'guest');
    rm.shutdown();
});

test('RoomManager handles pause by either peer, game_over, rematch, change_paddles, and disconnect', () => {
    const rm = new RoomManager();
    const host = createFakePeer('host');
    const guest = createFakePeer('guest');
    rm.registerPeer(host);
    rm.registerPeer(guest);

    rm.createRoom(host, { nickname: 'H', roomName: 'Duel', visibility: 'public', matchType: 'classic', protocolVersion: ONLINE_PROTOCOL_VERSION });
    const code = host.last('room_state').room.code;
    rm.requestJoin(guest, { nickname: 'G', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
    rm.approveGuest(host, true);
    rm.setPaddleReady(host, true);
    rm.setPaddleReady(guest, true);

    // Guest pauses -> stays paused until BOTH agree to resume
    rm.handlePauseToggle(guest, true);
    assert.equal(host.last('pause_state').state.paused, true);
    assert.equal(host.last('pause_state').state.byNickname, 'G');
    rm.handlePauseToggle(host, false);
    assert.equal(guest.last('pause_state').state.paused, true);
    assert.equal(guest.last('pause_state').state.resumeP1, true);
    assert.equal(guest.last('pause_state').state.resumeP2, false);
    rm.handlePauseToggle(guest, false);
    assert.equal(guest.last('pause_state').state.paused, false);
    assert.equal(guest.last('pause_state').state.resumeCountdown, true);

    // Mid-match pause REMATCH requires mutual consent (and clears conflicting resume vote)
    host.messages.length = 0;
    guest.messages.length = 0;
    rm.handlePauseToggle(host, true);
    assert.equal(guest.last('pause_state').state.paused, true);
    rm.handleRematchVote(guest, 'rematch');
    assert.equal(host.last('match_start'), null);
    assert.equal(host.last('pause_state').state.rematchP2, true);
    assert.equal(host.last('pause_state').state.rematchP1, false);
    rm.handlePauseToggle(host, false);
    assert.equal(host.last('match_start'), null);
    assert.equal(guest.last('pause_state').state.resumeP1, true);
    assert.equal(guest.last('pause_state').state.rematchP2, true);
    rm.handleRematchVote(host, 'rematch');
    assert.equal(host.last('match_start').settings.onlineRole, 'host');
    assert.equal(guest.last('match_start').settings.onlineRole, 'guest');
    assert.equal(host.last('room_state').room.phase, 'playing');

    // Legacy client game_snapshot gets warned with reload error
    rm.relayGameSnapshot(host, { seq: 1 });
    assert.equal(host.last('error').code, 'INVALID_STATE');
    assert.match(host.last('error').message, /reload/i);

    // Client-sent game_over is ignored (only server authoritative sim ends matches)
    const fakeResult = {
        mode: 'online',
        matchType: 'classic',
        paddleSkinP1: 'brown',
        paddleSkinP2: 'yellow',
        hostNickname: 'H',
        guestNickname: 'G',
        roomCode: code,
        player1Score: 5,
        player2Score: 3,
        winner: 1,
        suddenDeath: false,
    };
    rm.handleGameOver(host, fakeResult);
    assert.equal(guest.last('game_over'), null);
    assert.equal(host.last('room_state').room.phase, 'playing');

    // Authoritative server finish -> game_over -> rematch requires both votes
    rm.finishAuthoritativeMatch(code, fakeResult);
    assert.equal(guest.last('game_over').result.onlineRole, 'guest');
    assert.equal(host.last('game_over').result.onlineRole, 'host');

    host.messages.length = 0;
    guest.messages.length = 0;
    rm.handleRematchVote(guest, 'rematch');
    assert.equal(host.last('match_start'), null);
    rm.handleRematchVote(host, 'rematch');
    assert.equal(host.last('match_start').settings.onlineRole, 'host');
    assert.equal(guest.last('match_start').settings.onlineRole, 'guest');

    // Authoritative server finish -> change_paddles moves both back to paddle_select
    rm.finishAuthoritativeMatch(code, {
        ...fakeResult,
        player1Score: 1,
        player2Score: 2,
        winner: 2,
    });
    rm.handleRematchVote(guest, 'change_paddles');
    assert.equal(host.last('room_state').room.phase, 'paddle_select');
    assert.equal(guest.last('room_state').room.phase, 'paddle_select');

    // Guest disconnect returns host room to waiting
    rm.handleDisconnect(guest);
    assert.equal(host.last('peer_disconnected').nickname, 'G');
    assert.equal(host.last('room_state').room.phase, 'waiting');
    rm.shutdown();
});

test('parseClientMessage validates and rejects malformed payloads', () => {
    assert.equal(parseClientMessage('{bad').ok, false);
    assert.equal(parseClientMessage(JSON.stringify({ type: 'join_room', nickname: 'A', code: 'ABC123' })).ok, false);
    assert.equal(parseClientMessage(JSON.stringify({ type: 'join_room', nickname: 'Player', code: 'AB!' })).ok, false);

    const ok = parseClientMessage(JSON.stringify({
        type: 'create_room',
        nickname: '  Neo\u0000  ',
        roomName: '  Cyber Arena  ',
        visibility: 'private',
        matchType: 'classic',
    }));
    assert.equal(ok.ok, true);
    if (ok.ok && ok.data.type === 'create_room') {
        assert.equal(ok.data.nickname, 'Neo');
        assert.equal(ok.data.roomName, 'Cyber Arena');
    }

    const baseSnap = {
        seq: 1,
        ball: { x: 400, y: 300, vx: 400, vy: 120, visible: true, alpha: 1, tint: 0xffffff },
        p1: { x: 32, y: 300, tint: 0xffffff, hitFlash: 0.75, frozen: false, bloodStacks: 0 },
        p2: { x: 768, y: 300, tint: 0xffffff, hitFlash: 180, frozen: false, bloodStacks: 0 },
        scoreP1: 0,
        scoreP2: 0,
        timerLabel: '0:59',
        statusText: '',
        statusColor: '#888888',
        suddenDeath: false,
        elapsedMs: 1200,
        isServing: false,
        countdown: { active: false, label: '1', mode: 'serve' },
        paused: false,
        crystals: [],
        darkGreenClones: [],
        synchro: null,
        flags: {
            audioSuppressed: false,
            invertP1: false,
            invertP2: false,
            kaActive: false,
            hadoukyuActive: false,
            habuActive: false,
            entakuActive: false,
            moonVolleyActive: false,
            zeroShikiActive: false,
            tezukaP1: false,
            tezukaP2: false,
            tezukaInside: false,
            raiActive: false,
            ballHidden: false,
        },
    };
    assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: baseSnap })).ok, true);
    const badSnap = { ...baseSnap, p1: { ...baseSnap.p1, hitFlash: -1 } };
    assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: badSnap })).ok, false);
});

test('Live WebSocket integration: create, join, approve, paddle ready, relay, and close', async () => {
    const server = await startOnlineServer({ host: '127.0.0.1', port: 0 });
    const url = `ws://127.0.0.1:${server.port}`;

    const openClient = () => new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const queue = [];
        const waiters = [];
        ws.on('message', (data) => {
            const msg = JSON.parse(data.toString('utf8'));
            const idx = waiters.findIndex((w) => w.pred(msg));
            if (idx >= 0) {
                const [w] = waiters.splice(idx, 1);
                w.resolve(msg);
            } else {
                queue.push(msg);
            }
        });
        ws.once('open', () => resolve({
            ws,
            send: (obj) => ws.send(JSON.stringify(obj)),
            waitFor: (pred) => {
                const qIdx = queue.findIndex(pred);
                if (qIdx >= 0) return Promise.resolve(queue.splice(qIdx, 1)[0]);
                return new Promise((res, rej) => {
                    const timer = setTimeout(() => rej(new Error('WS wait timeout')), 4000);
                    waiters.push({
                        pred,
                        resolve: (m) => { clearTimeout(timer); res(m); },
                    });
                });
            },
        }));
        ws.once('error', reject);
    });

    try {
        const host = await openClient();
        const guest = await openClient();

        await host.waitFor((m) => m.type === 'rooms_list');
        await guest.waitFor((m) => m.type === 'rooms_list');

        host.send({ type: 'create_room', nickname: 'HostOne', roomName: 'LAN Test', visibility: 'public', matchType: 'classic', protocolVersion: ONLINE_PROTOCOL_VERSION });
        const created = await host.waitFor((m) => m.type === 'room_state');
        const code = created.room.code;

        const list = await guest.waitFor((m) => m.type === 'rooms_list' && m.rooms.some((r) => r.code === code));
        assert.equal(list.rooms[0].name, 'LAN Test');

        guest.send({ type: 'join_room', nickname: 'GuestTwo', code, protocolVersion: ONLINE_PROTOCOL_VERSION });
        await guest.waitFor((m) => m.type === 'join_pending');
        const pending = await host.waitFor((m) => m.type === 'room_state' && m.room.phase === 'pending_approval');
        assert.equal(pending.room.pendingGuestNickname, 'GuestTwo');

        host.send({ type: 'approve_guest', accept: true });
        await host.waitFor((m) => m.type === 'room_state' && m.room.phase === 'paddle_select');
        await guest.waitFor((m) => m.type === 'room_state' && m.room.phase === 'paddle_select');

        host.send({ type: 'paddle_ready', ready: true });
        guest.send({ type: 'paddle_ready', ready: true });
        const startHost = await host.waitFor((m) => m.type === 'match_start');
        const startGuest = await guest.waitFor((m) => m.type === 'match_start');
        assert.equal(startHost.settings.onlineRole, 'host');
        assert.equal(startGuest.settings.onlineRole, 'guest');

        // Server-authoritative simulation: both P1 and P2 receive game_snapshot and P2 input is accepted
        guest.send({ type: 'player_input', input: { up: true, down: false } });
        host.send({ type: 'player_input', input: { up: false, down: true } });
        const snapHost = await host.waitFor((m) => m.type === 'game_snapshot');
        const snapGuest = await guest.waitFor((m) => m.type === 'game_snapshot');
        assert.equal(typeof snapHost.snapshot.seq, 'number');
        assert.equal(typeof snapGuest.snapshot.seq, 'number');

        host.ws.close();
        guest.ws.close();
    } finally {
        await server.close();
    }
});
