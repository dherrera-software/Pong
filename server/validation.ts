import { z } from 'zod';
import {
    MAX_FX_EVENTS_PER_BATCH,
    NICKNAME_MAX,
    NICKNAME_MIN,
    PADDLE_SKIN_COUNT,
    ROOM_CODE_REGEX,
    ROOM_NAME_MAX,
    ROOM_NAME_MIN,
    type ClientMessage,
} from '../shared/online-protocol';

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

function sanitizeText(value: string): string {
    return value.replace(CONTROL_CHARS_RE, '').replace(/\s+/g, ' ').trim();
}

const nicknameSchema = z
    .string()
    .transform(sanitizeText)
    .refine((v) => v.length >= NICKNAME_MIN && v.length <= NICKNAME_MAX, {
        message: `Nickname must be ${NICKNAME_MIN}-${NICKNAME_MAX} characters`,
    });

const roomNameSchema = z
    .string()
    .transform(sanitizeText)
    .refine((v) => v.length >= ROOM_NAME_MIN && v.length <= ROOM_NAME_MAX, {
        message: `Room name must be ${ROOM_NAME_MIN}-${ROOM_NAME_MAX} characters`,
    });

const roomCodeSchema = z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => ROOM_CODE_REGEX.test(v), {
        message: 'Room code must be 6 uppercase letters or digits',
    });

const matchTypeSchema = z.enum(['classic', 'best_of_3', 'tennis']);
const visibilitySchema = z.enum(['public', 'private']);
const finiteNum = z.number().finite();
const boundedCoord = z.number().finite().min(-500).max(2000);
const boundedVel = z.number().finite().min(-4000).max(4000);
const colorInt = z.number().int().min(0).max(0xffffff);
const playerNum = z.union([z.literal(1), z.literal(2)]);
const dirSign = z.union([z.literal(1), z.literal(-1)]);

const paddleSkinSchema = z.enum([
    'white', 'green', 'cyan', 'yellow', 'pink', 'purple', 'orange',
    'red', 'gray', 'black', 'blue', 'gold', 'brown', 'dark_green',
]);

const guestInputSchema = z.object({
    up: z.boolean(),
    down: z.boolean(),
    rai: z.boolean().optional(),
    y: boundedCoord.optional(),
});

const paddleSnapSchema = z.object({
    x: boundedCoord,
    y: boundedCoord,
    tint: colorInt,
    hitFlash: finiteNum.min(0).max(1000),
    frozen: z.boolean(),
    bloodStacks: z.number().int().min(0).max(10),
    speed: finiteNum.min(0).max(2000).optional(),
    stunned: z.boolean().optional(),
});

const snapshotSchema = z.object({
    seq: z.number().int().min(0),
    ball: z.object({
        x: boundedCoord,
        y: boundedCoord,
        vx: boundedVel,
        vy: boundedVel,
        visible: z.boolean(),
        alpha: finiteNum.min(0).max(1),
        tint: colorInt,
        snap: z.boolean().optional(),
    }),
    p1: paddleSnapSchema,
    p2: paddleSnapSchema,
    scoreP1: z.number().int().min(0).max(999),
    scoreP2: z.number().int().min(0).max(999),
    timerLabel: z.string().max(24),
    statusText: z.string().max(64),
    statusColor: z.string().max(24),
    suddenDeath: z.boolean(),
    elapsedMs: finiteNum.min(0).max(3_600_000),
    isServing: z.boolean(),
    countdown: z.object({
        active: z.boolean(),
        label: z.string().max(8),
        mode: z.enum(['serve', 'resume']),
    }),
    paused: z.boolean(),
    crystals: z.array(z.object({
        id: z.number().int().min(0).max(10000),
        x: boundedCoord,
        y: boundedCoord,
        variant: z.number().int().min(0).max(16),
        frozen: z.boolean().optional(),
    })).max(20),
    darkGreenClones: z.array(z.object({
        x: boundedCoord,
        y: boundedCoord,
        owner: playerNum,
    })).max(10),
    synchro: z.object({
        active: z.boolean(),
        owner: playerNum,
        x: boundedCoord,
        y: boundedCoord,
    }).nullable(),
    tezuka: z.object({
        player: playerNum,
        proximity: finiteNum.min(0).max(1),
    }).nullable().optional(),
    entaku: z.object({
        phase: z.enum(['charging', 'launched']),
        originX: boundedCoord,
        originY: boundedCoord,
        vx: boundedVel,
        vy: boundedVel,
        chargeProgress: finiteNum.min(0).max(1),
        flightProgress: finiteNum.min(0).max(1),
    }).nullable().optional(),
    habu: z.object({
        id: z.number().int().min(0),
        segIndex: z.number().int().min(0).max(3),
        segProgress: finiteNum.min(0).max(1),
        segments: z.array(z.object({
            p0: z.object({ x: boundedCoord, y: boundedCoord }),
            p1: z.object({ x: boundedCoord, y: boundedCoord }),
            p2: z.object({ x: boundedCoord, y: boundedCoord }),
            p3: z.object({ x: boundedCoord, y: boundedCoord }),
            durationMs: finiteNum.min(1).max(5000),
            flashAtEnd: z.boolean(),
        })).min(1).max(4),
    }).nullable().optional(),
    flags: z.object({
        audioSuppressed: z.boolean(),
        invertP1: z.boolean(),
        invertP2: z.boolean(),
        kaActive: z.boolean(),
        hadoukyuActive: z.boolean(),
        habuActive: z.boolean(),
        entakuActive: z.boolean(),
        moonVolleyActive: z.boolean(),
        zeroShikiActive: z.boolean(),
        tezukaP1: z.boolean(),
        tezukaP2: z.boolean(),
        tezukaInside: z.boolean(),
        raiActive: z.boolean(),
        ballHidden: z.boolean(),
        knuckleActive: z.boolean().optional(),
        bigBangActive: z.boolean().optional(),
        bigBangBoosted: z.boolean().optional(),
    }),
});

const fxEventSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('sfx'), key: z.string().min(1).max(32) }),
    z.object({ type: z.literal('sparks'), x: boundedCoord, y: boundedCoord, color: colorInt, count: z.number().int().min(1).max(40) }),
    z.object({ type: z.literal('shake'), duration: finiteNum.min(0).max(1000), intensity: finiteNum.min(0).max(0.05) }),
    z.object({ type: z.literal('flash'), duration: finiteNum.min(0).max(1000), r: z.number().int().min(0).max(255), g: z.number().int().min(0).max(255), b: z.number().int().min(0).max(255) }),
    z.object({ type: z.literal('yips_blink') }),
    z.object({ type: z.literal('ice_shatter'), x: boundedCoord, y: boundedCoord }),
    z.object({ type: z.literal('fu_wind'), x: boundedCoord, y: boundedCoord, vx: boundedVel, vy: boundedVel }),
    z.object({ type: z.literal('ka_ignite'), x: boundedCoord, y: boundedCoord, vx: boundedVel, vy: boundedVel }),
    z.object({ type: z.literal('hadoukyu_start'), vx: boundedVel, vy: boundedVel }),
    z.object({ type: z.literal('hadoukyu_end') }),
    z.object({ type: z.literal('rai_teleport'), player: playerNum, fromY: boundedCoord, toY: boundedCoord }),
    z.object({ type: z.literal('rai_shot'), x: boundedCoord, y: boundedCoord }),
    z.object({ type: z.literal('phantom'), x: boundedCoord, y: boundedCoord, color: colorInt }),
    z.object({ type: z.literal('eighth_spawn'), x: boundedCoord, y: boundedCoord, vx: boundedVel, vy: boundedVel, seed: z.number().int().min(0).max(0xffffffff).optional() }),
    z.object({ type: z.literal('eighth_clear') }),
    z.object({ type: z.literal('habu_flash'), x: boundedCoord, y: boundedCoord, radius: finiteNum.min(1).max(120) }),
    z.object({ type: z.literal('habu_clear') }),
    z.object({ type: z.literal('big_bang_burst'), x: boundedCoord, y: boundedCoord, vx: boundedVel, vy: boundedVel, kind: z.enum(['launch', 'wall', 'impact']) }),
    z.object({ type: z.literal('entaku_charge'), x: boundedCoord, y: boundedCoord }),
    z.object({ type: z.literal('entaku_launch'), x: boundedCoord, y: boundedCoord, dir: dirSign, vx: boundedVel.optional(), vy: boundedVel.optional() }),
    z.object({ type: z.literal('entaku_clear') }),
    z.object({ type: z.literal('zero_shiki_start'), x: boundedCoord, y: boundedCoord, dir: dirSign }),
    z.object({ type: z.literal('zero_shiki_clear') }),
    z.object({ type: z.literal('tezuka_pulse'), x: boundedCoord, y: boundedCoord }),
]);

const matchResultSchema = z.object({
    mode: z.literal('online'),
    matchType: matchTypeSchema,
    paddleSkinP1: paddleSkinSchema,
    paddleSkinP2: paddleSkinSchema,
    hostNickname: nicknameSchema,
    guestNickname: nicknameSchema,
    roomCode: roomCodeSchema,
    player1Score: z.number().int().min(0).max(999),
    player2Score: z.number().int().min(0).max(999),
    winner: playerNum,
    suddenDeath: z.boolean(),
});

const rtcSignalSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('offer'), sdp: z.string().min(1).max(16_000) }),
    z.object({ kind: z.literal('answer'), sdp: z.string().min(1).max(16_000) }),
    z.object({
        kind: z.literal('ice'),
        candidate: z.string().max(2048),
        sdpMid: z.string().max(64).nullable().optional(),
        sdpMLineIndex: z.number().int().min(0).max(16).nullable().optional(),
    }),
]);

const clientMessageSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('list_rooms') }),
    z.object({
        type: z.literal('create_room'),
        nickname: nicknameSchema,
        roomName: roomNameSchema,
        visibility: visibilitySchema,
        matchType: matchTypeSchema,
        protocolVersion: z.number().int().min(1).max(1000).optional(),
    }),
    z.object({
        type: z.literal('join_room'),
        nickname: nicknameSchema,
        code: roomCodeSchema,
        protocolVersion: z.number().int().min(1).max(1000).optional(),
    }),
    z.object({ type: z.literal('cancel_join') }),
    z.object({ type: z.literal('approve_guest'), accept: z.boolean() }),
    z.object({
        type: z.literal('paddle_cursor'),
        skinIndex: z.number().int().min(0).max(PADDLE_SKIN_COUNT - 1),
    }),
    z.object({ type: z.literal('paddle_ready'), ready: z.boolean() }),
    z.object({ type: z.literal('player_input'), input: guestInputSchema }),
    z.object({ type: z.literal('guest_input'), input: guestInputSchema }),
    z.object({ type: z.literal('game_snapshot'), snapshot: snapshotSchema }),
    z.object({ type: z.literal('game_fx'), events: z.array(fxEventSchema).max(MAX_FX_EVENTS_PER_BATCH) }),
    z.object({ type: z.literal('pause_toggle'), paused: z.boolean() }),
    z.object({ type: z.literal('game_over'), result: matchResultSchema }),
    z.object({ type: z.literal('rtc_signal'), signal: rtcSignalSchema }),
    z.object({ type: z.literal('rtc_ready'), ready: z.boolean() }),
    z.object({ type: z.literal('p2p_game_over'), result: matchResultSchema }),
    z.object({ type: z.literal('p2p_rematch') }),
    z.object({ type: z.literal('rematch_vote'), action: z.enum(['rematch', 'change_paddles']) }),
    z.object({ type: z.literal('leave_room') }),
    z.object({ type: z.literal('ping') }),
]);

export function parseClientMessage(raw: string): { ok: true; data: ClientMessage } | { ok: false; error: string } {
    let parsedJson: unknown;
    try {
        parsedJson = JSON.parse(raw);
    } catch {
        return { ok: false, error: 'Malformed JSON message' };
    }

    const result = clientMessageSchema.safeParse(parsedJson);
    if (!result.success) {
        const firstIssue = result.error.issues[0];
        return { ok: false, error: firstIssue ? firstIssue.message : 'Invalid message payload' };
    }

    return { ok: true, data: result.data as ClientMessage };
}
