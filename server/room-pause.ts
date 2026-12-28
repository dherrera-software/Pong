import type { PauseStatePayload } from '../shared/online-protocol';
import type { RoomRecord } from './room-helpers';

export function buildPauseStatePayload(
    room: RoomRecord,
    byNickname: string,
    resumeCountdown: boolean
): PauseStatePayload {
    return {
        paused: room.paused,
        byNickname,
        resumeCountdown,
        resumeP1: room.resumeP1,
        resumeP2: room.resumeP2,
        rematchP1: room.rematchP1,
        rematchP2: room.rematchP2,
    };
}

export function resetPauseVotes(room: RoomRecord): void {
    room.resumeP1 = false;
    room.resumeP2 = false;
    room.rematchP1 = false;
    room.rematchP2 = false;
}

export function applyPauseVote(
    room: RoomRecord,
    player: 1 | 2,
    paused: boolean
): { changed: boolean; resumed: boolean; payload: PauseStatePayload } {
    const nickname = player === 1 ? room.host.nickname : (room.guest?.nickname ?? 'RIVAL');

    if (paused) {
        if (room.paused) {
            return { changed: false, resumed: false, payload: buildPauseStatePayload(room, room.pausedBy, false) };
        }
        room.paused = true;
        room.pausedBy = nickname;
        resetPauseVotes(room);
        return { changed: true, resumed: false, payload: buildPauseStatePayload(room, nickname, false) };
    }

    if (!room.paused) {
        return { changed: false, resumed: false, payload: buildPauseStatePayload(room, nickname, false) };
    }

    if (player === 1) {
        room.resumeP1 = true;
        room.rematchP1 = false;
    } else {
        room.resumeP2 = true;
        room.rematchP2 = false;
    }

    if (room.resumeP1 && room.resumeP2) {
        room.paused = false;
        resetPauseVotes(room);
        return { changed: true, resumed: true, payload: buildPauseStatePayload(room, nickname, true) };
    }

    return { changed: true, resumed: false, payload: buildPauseStatePayload(room, room.pausedBy, false) };
}

export function applyMidMatchRematchVote(
    room: RoomRecord,
    player: 1 | 2
): { bothAgreed: boolean; payload: PauseStatePayload } {
    if (player === 1) {
        room.rematchP1 = true;
        room.resumeP1 = false;
    } else {
        room.rematchP2 = true;
        room.resumeP2 = false;
    }
    return {
        bothAgreed: room.rematchP1 && room.rematchP2,
        payload: buildPauseStatePayload(room, room.pausedBy, false),
    };
}
