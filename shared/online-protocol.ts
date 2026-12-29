export const ROOM_CODE_LENGTH = 6;
/** Alfabeto alfanumérico en mayúsculas sin caracteres ambiguos (0/O/1/I). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;
export const ROOM_NAME_MIN = 3;
export const ROOM_NAME_MAX = 24;

export const DEFAULT_WS_PORT = 3001;
export const ONLINE_PROTOCOL_VERSION = 4;
export const MAX_WS_PAYLOAD_BYTES = 32 * 1024;
export const MAX_FX_EVENTS_PER_BATCH = 24;
export const PADDLE_SKIN_COUNT = 14;

export type OnlineMatchType = 'classic' | 'best_of_3' | 'tennis';
export type OnlinePaddleSkin =
    | 'white'
    | 'green'
    | 'cyan'
    | 'yellow'
    | 'pink'
    | 'purple'
    | 'orange'
    | 'red'
    | 'gray'
    | 'black'
    | 'blue'
    | 'gold'
    | 'brown'
    | 'dark_green';

export type RoomVisibility = 'public' | 'private';
export type RoomPhase = 'waiting' | 'pending_approval' | 'paddle_select' | 'playing' | 'game_over';
export type OnlineRole = 'host' | 'guest';
export type OnlineTransport = 'p2p' | 'server';
export type RematchAction = 'rematch' | 'change_paddles';

export type RtcSignalPayload =
    | { kind: 'offer'; sdp: string }
    | { kind: 'answer'; sdp: string }
    | { kind: 'ice'; candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };

export interface PublicRoomSummary {
    code: string;
    name: string;
    hostNickname: string;
    matchType: OnlineMatchType;
    status: 'open' | 'busy';
    createdAt: number;
}

export interface RoomStatePayload {
    code: string;
    name: string;
    visibility: RoomVisibility;
    matchType: OnlineMatchType;
    phase: RoomPhase;
    hostNickname: string;
    guestNickname: string | null;
    pendingGuestNickname: string | null;
    p1SkinIndex: number;
    p2SkinIndex: number;
    p1Ready: boolean;
    p2Ready: boolean;
    rematchP1: boolean;
    rematchP2: boolean;
}

export interface OnlineMatchSettings {
    mode: 'online';
    matchType: OnlineMatchType;
    paddleSkinP1: OnlinePaddleSkin;
    paddleSkinP2: OnlinePaddleSkin;
    onlineRole: OnlineRole;
    transport?: OnlineTransport;
    hostNickname: string;
    guestNickname: string;
    roomCode: string;
}

export interface OnlineGameResult extends OnlineMatchSettings {
    player1Score: number;
    player2Score: number;
    winner: 1 | 2;
    suddenDeath: boolean;
}

export interface GuestInputPayload {
    up: boolean;
    down: boolean;
    rai?: boolean;
    y?: number;
}

export interface SnapshotCrystal {
    id: number;
    x: number;
    y: number;
    variant: number;
    frozen?: boolean;
}

export interface SnapshotClone {
    x: number;
    y: number;
    owner: 1 | 2;
}

export interface SnapshotHabuSegment {
    p0: { x: number; y: number };
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    p3: { x: number; y: number };
    durationMs: number;
    flashAtEnd: boolean;
}

export interface GameSnapshotPayload {
    seq: number;
    ball: {
        x: number;
        y: number;
        vx: number;
        vy: number;
        visible: boolean;
        alpha: number;
        tint: number;
        snap?: boolean;
    };
    p1: {
        x: number;
        y: number;
        tint: number;
        hitFlash: number;
        frozen: boolean;
        bloodStacks: number;
        speed?: number;
        stunned?: boolean;
    };
    p2: {
        x: number;
        y: number;
        tint: number;
        hitFlash: number;
        frozen: boolean;
        bloodStacks: number;
        speed?: number;
        stunned?: boolean;
    };
    scoreP1: number;
    scoreP2: number;
    timerLabel: string;
    statusText: string;
    statusColor: string;
    suddenDeath: boolean;
    elapsedMs: number;
    isServing: boolean;
    countdown: {
        active: boolean;
        label: string;
        mode: 'serve' | 'resume';
    };
    paused: boolean;
    crystals: SnapshotCrystal[];
    darkGreenClones: SnapshotClone[];
    synchro: {
        active: boolean;
        owner: 1 | 2;
        x: number;
        y: number;
    } | null;
    tezuka?: {
        player: 1 | 2;
        proximity: number;
    } | null;
    entaku?: {
        phase: 'charging' | 'launched';
        originX: number;
        originY: number;
        vx: number;
        vy: number;
        chargeProgress: number;
        flightProgress: number;
    } | null;
    habu?: {
        id: number;
        segIndex: number;
        segProgress: number;
        segments: SnapshotHabuSegment[];
    } | null;
    flags: {
        audioSuppressed: boolean;
        invertP1: boolean;
        invertP2: boolean;
        kaActive: boolean;
        hadoukyuActive: boolean;
        habuActive: boolean;
        entakuActive: boolean;
        moonVolleyActive: boolean;
        zeroShikiActive: boolean;
        tezukaP1: boolean;
        tezukaP2: boolean;
        tezukaInside: boolean;
        raiActive: boolean;
        ballHidden: boolean;
        knuckleActive?: boolean;
        bigBangActive?: boolean;
        bigBangBoosted?: boolean;
    };
}

export type GameFxEvent =
    | { type: 'sfx'; key: string }
    | { type: 'sparks'; x: number; y: number; color: number; count: number }
    | { type: 'shake'; duration: number; intensity: number }
    | { type: 'flash'; duration: number; r: number; g: number; b: number }
    | { type: 'yips_blink' }
    | { type: 'ice_shatter'; x: number; y: number }
    | { type: 'fu_wind'; x: number; y: number; vx: number; vy: number }
    | { type: 'ka_ignite'; x: number; y: number; vx: number; vy: number }
    | { type: 'hadoukyu_start'; vx: number; vy: number }
    | { type: 'hadoukyu_end' }
    | { type: 'rai_teleport'; player: 1 | 2; fromY: number; toY: number }
    | { type: 'rai_shot'; x: number; y: number }
    | { type: 'phantom'; x: number; y: number; color: number }
    | { type: 'eighth_spawn'; x: number; y: number; vx: number; vy: number; seed?: number }
    | { type: 'eighth_clear' }
    | { type: 'habu_flash'; x: number; y: number; radius: number }
    | { type: 'habu_clear' }
    | { type: 'big_bang_burst'; x: number; y: number; vx: number; vy: number; kind: 'launch' | 'wall' | 'impact' }
    | { type: 'entaku_charge'; x: number; y: number }
    | { type: 'entaku_launch'; x: number; y: number; dir: 1 | -1; vx?: number; vy?: number }
    | { type: 'entaku_clear' }
    | { type: 'zero_shiki_start'; x: number; y: number; dir: 1 | -1 }
    | { type: 'zero_shiki_clear' }
    | { type: 'tezuka_pulse'; x: number; y: number };

export interface PauseStatePayload {
    paused: boolean;
    byNickname: string;
    resumeCountdown?: boolean;
    resumeP1?: boolean;
    resumeP2?: boolean;
    rematchP1?: boolean;
    rematchP2?: boolean;
}

export type ErrorCode =
    | 'INVALID_MESSAGE'
    | 'RATE_LIMITED'
    | 'ROOM_NOT_FOUND'
    | 'ROOM_BUSY'
    | 'ROOM_FULL'
    | 'NOT_IN_ROOM'
    | 'NOT_HOST'
    | 'INVALID_STATE'
    | 'SAME_PADDLE';

export type ClientMessage =
    | { type: 'list_rooms' }
    | { type: 'create_room'; nickname: string; roomName: string; visibility: RoomVisibility; matchType: OnlineMatchType; protocolVersion?: number }
    | { type: 'join_room'; nickname: string; code: string; protocolVersion?: number }
    | { type: 'cancel_join' }
    | { type: 'approve_guest'; accept: boolean }
    | { type: 'paddle_cursor'; skinIndex: number }
    | { type: 'paddle_ready'; ready: boolean }
    | { type: 'player_input'; input: GuestInputPayload }
    | { type: 'guest_input'; input: GuestInputPayload }
    | { type: 'game_snapshot'; snapshot: GameSnapshotPayload }
    | { type: 'game_fx'; events: GameFxEvent[] }
    | { type: 'pause_toggle'; paused: boolean }
    | { type: 'game_over'; result: Omit<OnlineGameResult, 'onlineRole'> }
    | { type: 'rematch_vote'; action: RematchAction }
    | { type: 'leave_room' }
    | { type: 'rtc_signal'; signal: RtcSignalPayload }
    | { type: 'rtc_ready'; ready: boolean }
    | { type: 'p2p_game_over'; result: Omit<OnlineGameResult, 'onlineRole'> }
    | { type: 'p2p_rematch' }
    | { type: 'ping' };

export type ServerMessage =
    | { type: 'rooms_list'; rooms: PublicRoomSummary[] }
    | { type: 'room_state'; room: RoomStatePayload; role: OnlineRole }
    | { type: 'join_pending'; code: string; roomName: string; hostNickname: string }
    | { type: 'join_rejected'; code: string; reason: string }
    | { type: 'room_closed'; reason: string }
    | { type: 'match_start'; settings: OnlineMatchSettings }
    | { type: 'guest_input'; input: GuestInputPayload }
    | { type: 'game_snapshot'; snapshot: GameSnapshotPayload }
    | { type: 'game_fx'; events: GameFxEvent[] }
    | { type: 'pause_state'; state: PauseStatePayload }
    | { type: 'game_over'; result: OnlineGameResult }
    | { type: 'peer_disconnected'; nickname: string }
    | { type: 'rtc_signal'; signal: RtcSignalPayload }
    | { type: 'error'; code: ErrorCode; message: string }
    | { type: 'pong' };
