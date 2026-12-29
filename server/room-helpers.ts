import {
    ROOM_CODE_ALPHABET,
    ROOM_CODE_LENGTH,
    type OnlineMatchType,
    type OnlinePaddleSkin,
    type OnlineTransport,
    type PublicRoomSummary,
    type RoomPhase,
    type RoomStatePayload,
    type RoomVisibility,
    type ServerMessage,
} from '../shared/online-protocol';

export const SKIN_LIST: readonly OnlinePaddleSkin[] = [
    'white', 'brown', 'yellow', 'gray', 'cyan', 'pink', 'green',
    'red', 'black', 'purple', 'gold', 'orange', 'dark_green', 'blue',
];

export interface PeerHandle {
    readonly id: string;
    send(msg: ServerMessage): void;
}

export interface RoomMember {
    peer: PeerHandle;
    nickname: string;
}

export interface RoomRecord {
    code: string;
    name: string;
    visibility: RoomVisibility;
    matchType: OnlineMatchType;
    phase: RoomPhase;
    createdAt: number;
    lastActivityAt: number;
    host: RoomMember;
    guest: RoomMember | null;
    pendingGuest: RoomMember | null;
    p1SkinIndex: number;
    p2SkinIndex: number;
    p1Ready: boolean;
    p2Ready: boolean;
    rematchP1: boolean;
    rematchP2: boolean;
    resumeP1: boolean;
    resumeP2: boolean;
    paused: boolean;
    pausedBy: string;
    rtcReadyP1: boolean;
    rtcReadyP2: boolean;
    rtcNegotiating: boolean;
    pendingP2pStartTimer: ReturnType<typeof setTimeout> | null;
    transport: OnlineTransport;
}

export function clearPendingP2pStart(room: RoomRecord): void {
    if (room.pendingP2pStartTimer !== null) {
        clearTimeout(room.pendingP2pStartTimer);
        room.pendingP2pStartTimer = null;
    }
}

export function resetRtcState(room: RoomRecord): void {
    clearPendingP2pStart(room);
    room.rtcReadyP1 = false;
    room.rtcReadyP2 = false;
    room.rtcNegotiating = false;
    room.transport = 'server';
}

export function schedulePendingP2pStart(
    room: RoomRecord,
    graceMs: number,
    onStart: (room: RoomRecord) => void
): void {
    clearPendingP2pStart(room);
    room.pendingP2pStartTimer = setTimeout(() => {
        room.pendingP2pStartTimer = null;
        if (room.phase === 'paddle_select' && room.p1Ready && room.p2Ready && room.guest) {
            onStart(room);
        }
    }, graceMs);
}

export function generateUniqueRoomCode(existingCodes: { has(code: string): boolean }): string {
    const len = ROOM_CODE_ALPHABET.length;
    for (let attempt = 0; attempt < 64; attempt++) {
        const bytes = new Uint8Array(ROOM_CODE_LENGTH);
        globalThis.crypto.getRandomValues(bytes);
        let code = '';
        for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
            code += ROOM_CODE_ALPHABET[bytes[i] % len];
        }
        if (!existingCodes.has(code)) return code;
    }
    throw new Error('Could not generate unique room code');
}

export function toRoomStatePayload(room: RoomRecord): RoomStatePayload {
    return {
        code: room.code,
        name: room.name,
        visibility: room.visibility,
        matchType: room.matchType,
        phase: room.phase,
        hostNickname: room.host.nickname,
        guestNickname: room.guest?.nickname ?? null,
        pendingGuestNickname: room.pendingGuest?.nickname ?? null,
        p1SkinIndex: room.p1SkinIndex,
        p2SkinIndex: room.p2SkinIndex,
        p1Ready: room.p1Ready,
        p2Ready: room.p2Ready,
        rematchP1: room.rematchP1,
        rematchP2: room.rematchP2,
    };
}

export function toPublicRoomSummary(room: RoomRecord): PublicRoomSummary {
    return {
        code: room.code,
        name: room.name,
        hostNickname: room.host.nickname,
        matchType: room.matchType,
        status: room.phase === 'waiting' ? 'open' : 'busy',
        createdAt: room.createdAt,
    };
}
