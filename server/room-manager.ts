import {
    ONLINE_PROTOCOL_VERSION,
    type GameFxEvent,
    type GameSnapshotPayload,
    type GuestInputPayload,
    type OnlineGameResult,
    type OnlineMatchSettings,
    type OnlineMatchType,
    type RematchAction,
    type RoomVisibility,
    type RtcSignalPayload,
    type ServerMessage,
} from '../shared/online-protocol';
import {
    SKIN_LIST,
    clearPendingP2pStart,
    generateUniqueRoomCode,
    resetRtcState,
    schedulePendingP2pStart,
    toPublicRoomSummary,
    toRoomStatePayload,
    type PeerHandle,
    type RoomRecord,
} from './room-helpers';
import { applyMidMatchRematchVote, applyPauseVote, resetPauseVotes } from './room-pause';
import { RoomSimRunner } from './room-sim-runner';

export type { PeerHandle };

export const MAX_ROOMS = 100;
export const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const P2P_READY_GRACE_MS = 2200;
const OUTDATED_CLIENT_MSG = 'Outdated game version — reload page (Ctrl+Shift+R)';

export class RoomManager {
    private readonly peers = new Map<string, PeerHandle>();
    private readonly rooms = new Map<string, RoomRecord>();
    private readonly peerToRoom = new Map<string, string>();
    private readonly peerToPendingRoom = new Map<string, string>();
    private readonly simRunner = new RoomSimRunner();

    public registerPeer(peer: PeerHandle): void {
        this.peers.set(peer.id, peer);
        peer.send({ type: 'rooms_list', rooms: this.getPublicRooms() });
    }

    public getPublicRooms() {
        const list = [];
        for (const room of this.rooms.values()) {
            if (room.visibility !== 'public') continue;
            list.push(toPublicRoomSummary(room));
        }
        list.sort((a, b) => b.createdAt - a.createdAt);
        return list;
    }

    public sendRoomsList(peer: PeerHandle): void {
        peer.send({ type: 'rooms_list', rooms: this.getPublicRooms() });
    }

    public createRoom(
        peer: PeerHandle,
        input: { nickname: string; roomName: string; visibility: RoomVisibility; matchType: OnlineMatchType; protocolVersion?: number },
        now: number = Date.now()
    ): void {
        if (!this.requireCurrentProtocol(peer, input.protocolVersion)) return;
        if (this.rooms.size >= MAX_ROOMS) {
            this.sendError(peer, 'ROOM_FULL', 'Server reached maximum number of active rooms');
            return;
        }
        // Si el usuario estaba en otra sala o solicitud pendiente, limpiarla primero.
        this.leaveRoom(peer);
        const code = this.generateUniqueCode();
        const room: RoomRecord = {
            code,
            name: input.roomName,
            visibility: input.visibility,
            matchType: input.matchType,
            phase: 'waiting',
            createdAt: now,
            lastActivityAt: now,
            host: { peer, nickname: input.nickname },
            guest: null,
            pendingGuest: null,
            p1SkinIndex: 1,
            p2SkinIndex: 2,
            p1Ready: false,
            p2Ready: false,
            rematchP1: false,
            rematchP2: false,
            resumeP1: false,
            resumeP2: false,
            paused: false,
            pausedBy: '',
            rtcReadyP1: false,
            rtcReadyP2: false,
            rtcNegotiating: false,
            pendingP2pStartTimer: null,
            transport: 'server',
        };
        this.rooms.set(code, room);
        this.peerToRoom.set(peer.id, code);
        this.emitRoomState(room);
        if (room.visibility === 'public') this.broadcastRoomsList();
    }

    public requestJoin(
        peer: PeerHandle,
        input: { nickname: string; code: string; protocolVersion?: number },
        now: number = Date.now()
    ): void {
        if (!this.requireCurrentProtocol(peer, input.protocolVersion)) return;
        const code = input.code.trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
            this.sendError(peer, 'ROOM_NOT_FOUND', 'Room not found');
            return;
        }
        if (room.host.peer.id === peer.id || room.guest?.peer.id === peer.id) {
            this.sendError(peer, 'INVALID_STATE', 'Already in this room');
            return;
        }
        if (room.phase !== 'waiting') {
            this.sendError(peer, 'ROOM_BUSY', 'Room is busy');
            return;
        }
        // Limpiar cualquier otra sala o solicitud previa del retador.
        this.leaveRoom(peer);
        room.pendingGuest = { peer, nickname: input.nickname };
        room.phase = 'pending_approval';
        room.lastActivityAt = now;
        this.peerToPendingRoom.set(peer.id, room.code);
        peer.send({ type: 'join_pending', code: room.code, roomName: room.name, hostNickname: room.host.nickname });
        this.emitRoomState(room);
        if (room.visibility === 'public') this.broadcastRoomsList();
    }

    public cancelJoin(peer: PeerHandle, now: number = Date.now()): void {
        const code = this.peerToPendingRoom.get(peer.id);
        if (!code) return;
        this.peerToPendingRoom.delete(peer.id);
        const room = this.rooms.get(code);
        if (!room || room.pendingGuest?.peer.id !== peer.id) return;
        room.pendingGuest = null;
        if (room.phase === 'pending_approval') room.phase = 'waiting';
        room.lastActivityAt = now;
        this.emitRoomState(room);
        if (room.visibility === 'public') this.broadcastRoomsList();
    }

    public approveGuest(peer: PeerHandle, accept: boolean, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room) { this.sendError(peer, 'NOT_IN_ROOM', 'Not in a room'); return; }
        if (room.host.peer.id !== peer.id) { this.sendError(peer, 'NOT_HOST', 'Only the host can approve or reject players'); return; }
        if (room.phase !== 'pending_approval' || !room.pendingGuest) { this.sendError(peer, 'INVALID_STATE', 'No pending join request'); return; }
        const challenger = room.pendingGuest;
        this.peerToPendingRoom.delete(challenger.peer.id);
        room.pendingGuest = null;
        room.lastActivityAt = now;
        if (!accept) {
            room.phase = 'waiting';
            challenger.peer.send({ type: 'join_rejected', code: room.code, reason: 'Host declined your request' });
            this.emitRoomState(room);
            if (room.visibility === 'public') this.broadcastRoomsList();
            return;
        }
        room.guest = challenger;
        room.phase = 'paddle_select';
        room.p1SkinIndex = 1; room.p2SkinIndex = 2;
        room.p1Ready = false; room.p2Ready = false;
        resetPauseVotes(room);
        room.paused = false; room.pausedBy = '';
        resetRtcState(room);
        this.peerToRoom.set(challenger.peer.id, room.code);
        this.emitRoomState(room);
        if (room.visibility === 'public') this.broadcastRoomsList();
    }

    public setPaddleCursor(peer: PeerHandle, skinIndex: number, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'paddle_select') return;
        const isHost = room.host.peer.id === peer.id;
        if (isHost) { if (room.p1Ready) return; room.p1SkinIndex = skinIndex; }
        else if (room.guest?.peer.id === peer.id) { if (room.p2Ready) return; room.p2SkinIndex = skinIndex; }
        else return;
        room.lastActivityAt = now;
        this.emitRoomState(room);
    }

    public setPaddleReady(peer: PeerHandle, ready: boolean, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'paddle_select' || !room.guest) return;
        const isHost = room.host.peer.id === peer.id;
        if (!isHost && room.guest.peer.id !== peer.id) return;
        if (ready && room.p1SkinIndex === room.p2SkinIndex && (isHost ? room.p2Ready : room.p1Ready)) {
            this.sendError(peer, 'SAME_PADDLE', 'Cannot choose the same paddle style');
            return;
        }
        if (isHost) room.p1Ready = ready; else room.p2Ready = ready;
        room.lastActivityAt = now;
        if (!ready) clearPendingP2pStart(room);
        if (room.p1Ready && room.p2Ready && room.p1SkinIndex !== room.p2SkinIndex) {
            this.requestStartMatch(room);
            return;
        }
        this.emitRoomState(room);
    }

    public handlePlayerInput(peer: PeerHandle, input: GuestInputPayload, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'playing' || !room.guest) return;
        const player: 1 | 2 | null = room.host.peer.id === peer.id ? 1 : (room.guest.peer.id === peer.id ? 2 : null);
        if (!player) return;
        room.lastActivityAt = now;
        this.simRunner.setInput(room.code, player, input, now);
    }

    public relayGuestInput(peer: PeerHandle, input: GuestInputPayload, now: number = Date.now()): void {
        this.handlePlayerInput(peer, input, now);
    }

    public relayGameSnapshot(peer: PeerHandle, _snapshot: GameSnapshotPayload, _now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (room && room.phase === 'playing') {
            this.sendError(peer, 'INVALID_STATE', OUTDATED_CLIENT_MSG);
        }
    }

    public relayGameFx(_peer: PeerHandle, _events: GameFxEvent[], _now: number = Date.now()): void {
        // Ignorado: en modo servidor autoritativo, los FX se emiten desde el servidor.
    }

    public handlePauseToggle(peer: PeerHandle, paused: boolean, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'playing' || !room.guest) return;
        const player: 1 | 2 | null = room.host.peer.id === peer.id ? 1 : (room.guest.peer.id === peer.id ? 2 : null);
        if (!player) return;
        room.lastActivityAt = now;
        const res = applyPauseVote(room, player, paused);
        if (!res.changed) return;
        if (paused) this.simRunner.setPaused(room.code, true);
        else if (res.resumed) this.simRunner.setPaused(room.code, false);
        const msg: ServerMessage = { type: 'pause_state', state: res.payload };
        room.host.peer.send(msg);
        room.guest.peer.send(msg);
    }

    public handleGameOver(_peer: PeerHandle, _result: Omit<OnlineGameResult, 'onlineRole'>, _now: number = Date.now()): void {
        // Ignorado: en modo servidor solo ServerMatchSim cierra; en P2P se usa p2p_game_over.
    }

    public relayRtcSignal(peer: PeerHandle, signal: RtcSignalPayload, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || !room.guest) return;
        const target = room.host.peer.id === peer.id ? room.guest : (room.guest.peer.id === peer.id ? room.host : null);
        if (!target) return;
        room.rtcNegotiating = true;
        room.lastActivityAt = now;
        target.peer.send({ type: 'rtc_signal', signal });
    }

    public setRtcReady(peer: PeerHandle, ready: boolean, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || !room.guest) return;
        if (room.host.peer.id === peer.id) room.rtcReadyP1 = ready;
        else if (room.guest.peer.id === peer.id) room.rtcReadyP2 = ready;
        else return;
        room.lastActivityAt = now;
        if (room.pendingP2pStartTimer && room.rtcReadyP1 && room.rtcReadyP2 && room.phase === 'paddle_select' && room.p1Ready && room.p2Ready) {
            clearPendingP2pStart(room);
            this.startMatch(room);
        }
    }

    public handleP2pGameOver(peer: PeerHandle, result: Omit<OnlineGameResult, 'onlineRole'>, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'playing' || room.transport !== 'p2p' || room.host.peer.id !== peer.id) return;
        this.finishAuthoritativeMatch(room.code, result, now);
    }

    public handleP2pRematch(peer: PeerHandle, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || room.phase !== 'playing' || room.transport !== 'p2p' || room.host.peer.id !== peer.id || !room.guest) return;
        room.lastActivityAt = now;
        this.startMatch(room);
    }

    public finishAuthoritativeMatch(code: string, result: Omit<OnlineGameResult, 'onlineRole'>, now: number = Date.now()): void {
        const room = this.rooms.get(code);
        if (!room || room.phase !== 'playing' || !room.guest) return;
        this.simRunner.stopRoom(code);
        clearPendingP2pStart(room);
        room.phase = 'game_over';
        room.paused = false;
        resetPauseVotes(room);
        room.lastActivityAt = now;
        room.host.peer.send({ type: 'game_over', result: { ...result, onlineRole: 'host' } });
        room.guest.peer.send({ type: 'game_over', result: { ...result, onlineRole: 'guest' } });
        this.emitRoomState(room);
    }

    public handleRematchVote(peer: PeerHandle, action: RematchAction, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (!room || !room.guest) return;
        const isHost = room.host.peer.id === peer.id;
        if (!isHost && room.guest.peer.id !== peer.id) return;

        if (room.phase === 'playing' && room.paused && action === 'rematch') {
            room.lastActivityAt = now;
            const res = applyMidMatchRematchVote(room, isHost ? 1 : 2);
            if (res.bothAgreed) {
                this.startMatch(room);
                return;
            }
            const msg: ServerMessage = { type: 'pause_state', state: res.payload };
            room.host.peer.send(msg);
            room.guest.peer.send(msg);
            return;
        }

        if (room.phase !== 'game_over') return;
        room.lastActivityAt = now;
        if (action === 'change_paddles') {
            this.simRunner.stopRoom(room.code);
            clearPendingP2pStart(room);
            room.phase = 'paddle_select';
            room.p1Ready = false;
            room.p2Ready = false;
            resetPauseVotes(room);
            this.emitRoomState(room);
            return;
        }
        if (isHost) room.rematchP1 = true;
        else room.rematchP2 = true;
        if (room.rematchP1 && room.rematchP2) {
            this.startMatch(room);
            return;
        }
        this.emitRoomState(room);
    }

    public leaveRoom(peer: PeerHandle, now: number = Date.now()): void {
        if (this.peerToPendingRoom.has(peer.id)) {
            this.cancelJoin(peer, now);
        }

        const code = this.peerToRoom.get(peer.id);
        if (!code) return;
        this.peerToRoom.delete(peer.id);
        const room = this.rooms.get(code);
        if (!room) return;
        if (room.host.peer.id === peer.id) {
            this.simRunner.stopRoom(code);
            clearPendingP2pStart(room);
            const hostNick = room.host.nickname;
            if (room.guest) { this.peerToRoom.delete(room.guest.peer.id); room.guest.peer.send({ type: 'peer_disconnected', nickname: hostNick }); room.guest.peer.send({ type: 'room_closed', reason: 'Host left the room' }); }
            if (room.pendingGuest) { this.peerToPendingRoom.delete(room.pendingGuest.peer.id); room.pendingGuest.peer.send({ type: 'room_closed', reason: 'Host closed the room' }); }
            this.rooms.delete(code);
            if (room.visibility === 'public') this.broadcastRoomsList();
            return;
        }

        if (room.guest?.peer.id === peer.id) {
            this.simRunner.stopRoom(code);
            const guestNick = room.guest.nickname;
            room.guest = null; room.phase = 'waiting';
            room.p1Ready = false; room.p2Ready = false;
            resetPauseVotes(room);
            room.paused = false; room.pausedBy = '';
            resetRtcState(room);
            room.lastActivityAt = now;
            room.host.peer.send({ type: 'peer_disconnected', nickname: guestNick });
            this.emitRoomState(room);
            if (room.visibility === 'public') this.broadcastRoomsList();
        }
    }

    public handleDisconnect(peer: PeerHandle): void {
        this.leaveRoom(peer);
        this.peers.delete(peer.id);
    }

    public touchPeer(peer: PeerHandle, now: number = Date.now()): void {
        const room = this.getRoomForPeer(peer);
        if (room) room.lastActivityAt = now;
    }

    public pruneIdleRooms(now: number = Date.now()): number {
        let removed = 0;
        let publicChanged = false;
        for (const [code, room] of this.rooms.entries()) {
            if (now - room.lastActivityAt < ROOM_IDLE_TTL_MS) continue;
            this.peerToRoom.delete(room.host.peer.id);
            room.host.peer.send({ type: 'room_closed', reason: 'Room expired due to inactivity' });
            if (room.guest) {
                this.peerToRoom.delete(room.guest.peer.id);
                room.guest.peer.send({ type: 'room_closed', reason: 'Room expired due to inactivity' });
            }
            if (room.pendingGuest) {
                this.peerToPendingRoom.delete(room.pendingGuest.peer.id);
                room.pendingGuest.peer.send({ type: 'room_closed', reason: 'Room expired due to inactivity' });
            }
            if (room.visibility === 'public') publicChanged = true;
            this.simRunner.stopRoom(code);
            clearPendingP2pStart(room);
            this.rooms.delete(code);
            removed++;
        }
        if (publicChanged) this.broadcastRoomsList();
        return removed;
    }

    private requestStartMatch(room: RoomRecord): void {
        if ((room.rtcReadyP1 && room.rtcReadyP2) || !room.rtcNegotiating) {
            this.startMatch(room);
            return;
        }
        schedulePendingP2pStart(room, P2P_READY_GRACE_MS, (r) => this.startMatch(r));
        this.emitRoomState(room);
    }

    private startMatch(room: RoomRecord): void {
        if (!room.guest) return;
        clearPendingP2pStart(room);
        room.phase = 'playing';
        room.paused = false;
        room.pausedBy = '';
        resetPauseVotes(room);
        const useP2p = room.rtcReadyP1 && room.rtcReadyP2;
        room.transport = useP2p ? 'p2p' : 'server';

        const baseSettings: Omit<OnlineMatchSettings, 'onlineRole'> = {
            mode: 'online',
            matchType: room.matchType,
            paddleSkinP1: SKIN_LIST[room.p1SkinIndex] ?? 'white',
            paddleSkinP2: SKIN_LIST[room.p2SkinIndex] ?? 'cyan',
            transport: room.transport,
            hostNickname: room.host.nickname,
            guestNickname: room.guest.nickname,
            roomCode: room.code,
        };

        room.host.peer.send({ type: 'match_start', settings: { ...baseSettings, onlineRole: 'host' } });
        room.guest.peer.send({ type: 'match_start', settings: { ...baseSettings, onlineRole: 'guest' } });
        this.emitRoomState(room);
        if (room.visibility === 'public') this.broadcastRoomsList();
        if (!useP2p) {
            this.simRunner.startForRoom(room, baseSettings.paddleSkinP1, baseSettings.paddleSkinP2, (result) => {
                this.finishAuthoritativeMatch(room.code, result);
            });
        }
    }

    public shutdown(): void {
        for (const room of this.rooms.values()) clearPendingP2pStart(room);
        this.simRunner.stopAll();
    }

    private emitRoomState(room: RoomRecord): void {
        const payload = toRoomStatePayload(room);

        room.host.peer.send({ type: 'room_state', room: payload, role: 'host' });
        room.guest?.peer.send({ type: 'room_state', room: payload, role: 'guest' });
    }

    private broadcastRoomsList(): void {
        const msg: ServerMessage = { type: 'rooms_list', rooms: this.getPublicRooms() };
        for (const peer of this.peers.values()) {
            peer.send(msg);
        }
    }

    private getRoomForPeer(peer: PeerHandle): RoomRecord | null {
        const code = this.peerToRoom.get(peer.id);
        return code ? (this.rooms.get(code) ?? null) : null;
    }

    private generateUniqueCode(): string {
        return generateUniqueRoomCode(this.rooms);
    }

    private requireCurrentProtocol(peer: PeerHandle, version?: number): boolean {
        if (version === ONLINE_PROTOCOL_VERSION) return true;
        this.sendError(peer, 'INVALID_STATE', OUTDATED_CLIENT_MSG);
        return false;
    }

    private sendError(peer: PeerHandle, code: 'ROOM_NOT_FOUND' | 'ROOM_BUSY' | 'ROOM_FULL' | 'NOT_IN_ROOM' | 'NOT_HOST' | 'INVALID_STATE' | 'SAME_PADDLE', message: string): void {
        peer.send({ type: 'error', code, message });
    }
}
