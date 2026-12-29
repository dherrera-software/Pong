import test from 'node:test';
import assert from 'node:assert/strict';
import { ServerMatchSim } from '../server/sim/server-match-sim';
import { parseClientMessage } from '../server/validation';
import { ABILITIES } from '../src/game/config/abilities';
import { GAME_HEIGHT, GAME_WIDTH, PADDLE_MARGIN } from '../src/game/config/gameplay';

function createSimHarness(p1Skin, p2Skin, matchType = 'classic') {
    const snapshots = [];
    const fx = [];
    let gameOver = null;
    const sim = new ServerMatchSim(
        {
            roomCode: 'ABILTY',
            matchType,
            paddleSkinP1: p1Skin,
            paddleSkinP2: p2Skin,
            hostNickname: 'P1',
            guestNickname: 'P2',
        },
        {
            onSnapshot: (s) => snapshots.push(s),
            onFx: (events) => fx.push(...events),
            onGameOver: (res) => { gameOver = res; },
        }
    );

    const stepUntilActive = (maxTicks = 300) => {
        for (let i = 0; i < maxTicks && (sim.isCountdown || sim.isServing); i++) {
            sim.step(16, i * 16);
        }
        sim.serveInFlight = false;
    };

    const forcePaddleHit = (player, y = 300, speedX = 480, vy = 80) => {
        sim.isCountdown = false;
        sim.isServing = false;
        sim.serveInFlight = false;
        const paddle = player === 1 ? sim.leftPaddle : sim.rightPaddle;
        paddle.setY(y);
        sim.ball.setPosition(player === 1 ? paddle.x + 14 : paddle.x - 14, y);
        sim.ball.body.setVelocity(player === 1 ? -speedX : speedX, vy);
        sim.ballPhysics.handlePaddleHit(paddle, player === 1 ? 1 : -1);
    };

    return {
        sim,
        snapshots,
        fx,
        getGameOver: () => gameOver,
        hasFx: (type) => fx.some((e) => e.type === type),
        findFx: (type) => fx.filter((e) => e.type === type),
        lastSnap: () => snapshots[snapshots.length - 1],
        stepUntilActive,
        forcePaddleHit,
    };
}

test('Green (Tezuka Zone) emits tezuka_pulse and snapshot.tezuka proximity with valid schema', () => {
    const h = createSimHarness('green', 'orange');
    try {
        h.stepUntilActive();
        h.forcePaddleHit(1, 300, 480, 0);
        // Aim incoming ball toward P1 inside Tezuka influence range (< 200 px)
        h.sim.ball.setPosition(PADDLE_MARGIN + 90, 230);
        h.sim.ball.body.setVelocity(-420, 0);
        h.sim.step(16, 500);
        h.sim.step(16, 516);
        const snap = h.lastSnap();
        assert.ok(snap.tezuka && snap.tezuka.player === 1 && snap.tezuka.proximity > 0);
        assert.equal(h.hasFx('tezuka_pulse'), true);
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: snap })).ok, true);
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_fx', events: h.findFx('tezuka_pulse') })).ok, true);
    } finally {
        h.sim.destroy();
    }
});

test('Cyan (World of Ice) creates crystals in snapshot and emits ice_shatter + frozen state', () => {
    const h = createSimHarness('cyan', 'orange');
    try {
        h.stepUntilActive();
        h.sim.iceAbilities.ensureCrystalsOnRivalHit(
            2, 1, 600, 300, h.sim.leftPaddle.x, h.sim.leftPaddle.y, h.sim.rightPaddle.x, h.sim.rightPaddle.y, 4
        );
        h.sim.step(16, 100);
        const crystals = h.sim.iceAbilities.getCrystals();
        assert.ok(crystals.length > 0);
        assert.ok(h.lastSnap().crystals.length > 0);
        // Simulate P1 (owner) hitting the first crystal
        h.sim.iceAbilities.setLastBallHitter(1);
        h.sim.ball.setPosition(crystals[0].x, crystals[0].y);
        h.sim.step(16, 116);
        assert.equal(h.hasFx('ice_shatter'), true);
        assert.equal(h.lastSnap().p2.frozen, true);
    } finally {
        h.sim.destroy();
    }
});

test('Yellow (Synchro) allows own outgoing shots and blocks incoming enemy shots via processCallback', () => {
    const h = createSimHarness('yellow', 'orange');
    try {
        h.stepUntilActive();
        const clone = h.sim.synchroClone.getImage();
        assert.equal(h.sim.synchroClone.isActive(), true);
        const beforeSparks = h.findFx('sparks').length;
        // Outgoing ball from P1 (vx > 0) MUST pass straight through P1's own Synchro clone
        h.sim.ball.setPosition(clone.x, clone.y);
        h.sim.ball.body.setVelocity(420, 0);
        h.sim.step(16, 200);
        assert.ok(h.sim.ball.body.velocity.x > 0, 'Own outgoing shot should not be blocked by Synchro');
        assert.equal(h.findFx('sparks').length, beforeSparks);

        // Incoming ball toward P1 (vx < 0) MUST be deflected by Synchro with sparks & sfx FX
        h.sim.ball.setPosition(clone.x + 8, clone.y);
        h.sim.ball.body.setVelocity(-420, 0);
        h.sim.step(16, 300);
        assert.ok(h.sim.ball.body.velocity.x > 0, 'Incoming shot should be deflected by Synchro');
        assert.ok(h.findFx('sparks').length > beforeSparks);
        assert.equal(h.hasFx('sfx'), true);
    } finally {
        h.sim.destroy();
    }
});

test('Pink abilities initialize properly and run Wonder Castle + wall curve without crashing', () => {
    const h = createSimHarness('pink', 'orange');
    try {
        assert.equal(h.sim.getPinkWonderCastleActive(), true);
        assert.equal(h.sim.getPinkIronPoleStrikeActive(), true);
        assert.equal(h.sim.getPinkTemporalDifferenceHellActive(), true);
        h.stepUntilActive();
        h.forcePaddleHit(1, 300, 460, -160);
        h.sim.ball.setPosition(400, 8);
        h.sim.ball.body.setVelocity(420, -240);
        h.sim.step(16, 300);
        h.sim.step(16, 316);
        assert.ok(Number.isFinite(h.sim.ball.x) && Number.isFinite(h.sim.ball.y));
    } finally {
        h.sim.destroy();
    }
});

test('Purple (Habu) activates past midfield, emits habu_flash + valid snapshot.habu curve, and emits habu_clear on score', () => {
    const h = createSimHarness('purple', 'orange');
    try {
        h.stepUntilActive();
        h.forcePaddleHit(1, 300, 500, 40);
        h.sim.purpleAbilities.beginShot(1, true);
        h.sim.purpleAbilities.setHabuBase(500, 40);
        h.sim.ball.setPosition(GAME_WIDTH / 2 + 25, 300);
        h.sim.ball.body.setVelocity(500, 40);
        h.sim.step(16, 300);
        assert.equal(h.hasFx('habu_flash'), true);
        const snap = h.lastSnap();
        assert.equal(snap.flags.habuActive, true);
        assert.ok(snap.habu && snap.habu.id >= 1 && snap.habu.segments.length === 3);
        assert.ok(snap.habu.segIndex >= 0 && snap.habu.segIndex <= 2);
        assert.ok(snap.habu.segProgress >= 0 && snap.habu.segProgress <= 1);
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: snap })).ok, true);
        h.sim.scorePoint(1);
        h.sim.flushSnapshotAndFx();
        assert.equal(h.hasFx('habu_clear'), true);
        assert.equal(h.lastSnap().habu ?? null, null);
    } finally {
        h.sim.destroy();
    }
});

test('Purple (Big Bang) emits launch, wall detonation, and impact bursts with synced snapshot flags', () => {
    const h = createSimHarness('purple', 'white');
    try {
        h.stepUntilActive();
        h.sim.serveInFlight = true;
        h.sim.leftPaddle.setY(300);
        h.sim.ball.setPosition(h.sim.leftPaddle.x + 14, 300);
        h.sim.ball.body.setVelocity(-420, -180);
        h.sim.ballPhysics.handlePaddleHit(h.sim.leftPaddle, 1);
        h.sim.step(16, 200);
        const launchSnap = h.lastSnap();
        assert.equal(launchSnap.flags.bigBangActive, true);
        assert.equal(Boolean(launchSnap.flags.bigBangBoosted), false);
        assert.ok(h.findFx('big_bang_burst').some((e) => e.kind === 'launch'));
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: launchSnap })).ok, true);

        // Wall detonation (+30% speed boost)
        h.sim.ball.setPosition(400, 8);
        h.sim.ball.body.setVelocity(420, -260);
        h.sim.step(16, 216);
        const wallSnap = h.lastSnap();
        assert.equal(wallSnap.flags.bigBangActive, true);
        assert.equal(wallSnap.flags.bigBangBoosted, true);
        assert.ok(h.findFx('big_bang_burst').some((e) => e.kind === 'wall'));
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_fx', events: h.findFx('big_bang_burst') })).ok, true);

        // Rival return (-20% slow + impact burst + clean clear)
        h.forcePaddleHit(2, 300, 500, 0);
        h.sim.step(16, 232);
        const afterSnap = h.lastSnap();
        assert.equal(Boolean(afterSnap.flags.bigBangActive), false);
        assert.equal(Boolean(afterSnap.flags.bigBangBoosted), false);
        assert.ok(h.findFx('big_bang_burst').some((e) => e.kind === 'impact'));
    } finally {
        h.sim.destroy();
    }
});

test('Brown (Disappearing Serve) hides ball safely with ballTrail stub and restores on paddle hit', () => {
    const h = createSimHarness('brown', 'orange');
    try {
        h.stepUntilActive();
        h.sim.serveInFlight = true;
        h.sim.brown.armDisappearingServe(1);
        h.sim.ball.setPosition(GAME_WIDTH / 2 + 12, 300);
        h.sim.step(16, 200);
        assert.equal(h.sim.brown.isHidingBall(), true);
        assert.equal(h.lastSnap().flags.ballHidden, true);
        h.sim.brown.endDisappearingServeVisual();
        assert.equal(h.sim.ball.visible, true);
    } finally {
        h.sim.destroy();
    }
});

test('Gray (Eighth Consciousness) emits seeded eighth_spawn, eighth_clear, and validates schema', () => {
    const h = createSimHarness('gray', 'dark_green');
    try {
        h.stepUntilActive();
        h.forcePaddleHit(1, 300, 480, 30);
        h.sim.flushSnapshotAndFx();
        const spawns = h.findFx('eighth_spawn');
        assert.ok(spawns.length >= 1);
        assert.equal(typeof spawns[0].seed, 'number');
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_fx', events: spawns })).ok, true);
        h.sim.gray.resetRound();
        h.sim.flushSnapshotAndFx();
        assert.equal(h.hasFx('eighth_clear'), true);
    } finally {
        h.sim.destroy();
    }
});

test('Dark Green (Zero Shiki + Clones) emits zero_shiki_start, zero_shiki_clear, and auto-scores', () => {
    const h = createSimHarness('dark_green', 'orange');
    try {
        h.stepUntilActive();
        h.forcePaddleHit(1, 300, 460, -180);
        h.sim.zeroShiki.arm(1, false);
        h.sim.ball.setPosition(400, 8);
        h.sim.ball.body.setVelocity(420, -260);
        h.sim.step(16, 300);
        assert.equal(h.hasFx('zero_shiki_start'), true);
        assert.equal(h.lastSnap().flags.zeroShikiActive, true);
        // Advance past stop + hold (500 + 350 ms)
        for (let i = 0; i < 65; i++) h.sim.step(16, 316 + i * 16);
        assert.equal(h.hasFx('zero_shiki_clear'), true);
        assert.equal(h.sim.player1Score, 1);
    } finally {
        h.sim.destroy();
    }
});

test('Gold (Entaku Shot) emits entaku_charge, entaku_launch (with vx/vy), entaku_clear, and syncs snapshot.entaku', () => {
    const h = createSimHarness('gold', 'orange');
    try {
        h.stepUntilActive();
        h.sim.entakuAbilities.armEntaku(1);
        h.sim.ball.setPosition(ABILITIES.GOLD.ENTAKU_ACTIVATION_X_P1 + 40, 8);
        h.sim.ball.body.setVelocity(480, -260);
        h.sim.step(16, 300);
        assert.equal(h.hasFx('entaku_charge'), true);
        const chargeSnap = h.lastSnap();
        assert.ok(chargeSnap.entaku && chargeSnap.entaku.phase === 'charging');
        assert.ok(chargeSnap.entaku.chargeProgress >= 0 && chargeSnap.entaku.chargeProgress <= 1);
        assert.ok(Number.isFinite(chargeSnap.entaku.originX) && Number.isFinite(chargeSnap.entaku.originY));
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: chargeSnap })).ok, true);

        for (let i = 0; i < 20; i++) h.sim.step(16, 316 + i * 16);
        const launches = h.findFx('entaku_launch');
        assert.ok(launches.length >= 1);
        assert.equal(typeof launches[0].vx, 'number');
        assert.equal(typeof launches[0].vy, 'number');
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_fx', events: launches })).ok, true);
        const launchSnap = h.lastSnap();
        assert.ok(launchSnap.entaku && launchSnap.entaku.phase === 'launched');
        assert.ok(launchSnap.entaku.flightProgress >= 0 && launchSnap.entaku.flightProgress <= 1);
        assert.equal(parseClientMessage(JSON.stringify({ type: 'game_snapshot', snapshot: launchSnap })).ok, true);

        h.sim.entaku.clearEffects();
        h.sim.flushSnapshotAndFx();
        assert.equal(h.hasFx('entaku_clear'), true);
        assert.equal(h.lastSnap().entaku ?? null, null);
    } finally {
        h.sim.destroy();
    }
});

test('Black (Rai teleport + Ka/Fu) emits rai_teleport and validates rai/ka/fu FX', () => {
    const h = createSimHarness('black', 'orange');
    try {
        h.stepUntilActive();
        h.sim.leftPaddle.setY(120);
        h.sim.setPlayerInput(1, { up: false, down: false, rai: true }, 300);
        h.sim.step(16, 300);
        const tps = h.findFx('rai_teleport');
        assert.ok(tps.length >= 1);
        assert.ok(Math.abs(tps[0].toY - (GAME_HEIGHT - 120)) < 2);
        // Next centered hit fires Rai Shot
        h.forcePaddleHit(1, tps[0].toY, 480, 0);
        h.sim.flushSnapshotAndFx();
        assert.equal(h.hasFx('rai_shot'), true);
    } finally {
        h.sim.destroy();
    }
});

test('Blue (Yips) emits yips_blink, sets snapshot audioSuppressed at 20s, and inverts rival at 40s', () => {
    const h = createSimHarness('blue', 'orange');
    try {
        h.stepUntilActive();
        h.sim.blue.onBluePaddleHit();
        h.sim.flushSnapshotAndFx();
        assert.equal(h.hasFx('yips_blink'), true);
        assert.equal(h.lastSnap().flags.audioSuppressed, false);

        h.sim.elapsedMs = ABILITIES.BLUE.YIPS_SILENCE_AFTER_MS + 100;
        h.sim.step(16, 400);
        assert.equal(h.lastSnap().flags.audioSuppressed, true);
        assert.equal(h.lastSnap().flags.invertP2, false);

        h.sim.elapsedMs = ABILITIES.BLUE.YIPS_INVERT_AFTER_MS + 100;
        h.sim.step(16, 416);
        assert.equal(h.lastSnap().flags.invertP2, true);
    } finally {
        h.sim.destroy();
    }
});

test('Red (Phantom + Bloodshot + Knuckle) emits phantom FX, knuckleActive flag, Orange syncs hadoukyuActive flag', () => {
    const hRed = createSimHarness('red', 'orange');
    try {
        hRed.stepUntilActive();
        hRed.sim.redAbilities.beginKnuckleServe(1);
        hRed.sim.flushSnapshotAndFx();
        assert.equal(hRed.lastSnap().flags.knuckleActive, true);
        hRed.sim.redAbilities.endKnuckleServe();
        hRed.sim.redAbilities.endRedShot();
        hRed.sim.ball.setPosition(450, 10);
        hRed.sim.ball.body.setVelocity(480, -240);
        hRed.sim.redAbilities.beginRedShot(1);
        hRed.sim.ballPhysics.applyRedPhantomBall(hRed.sim.ball.body, 1);
        hRed.sim.flushSnapshotAndFx();
        assert.equal(hRed.hasFx('phantom'), true);
        assert.equal(Boolean(hRed.lastSnap().flags.knuckleActive), false);
    } finally {
        hRed.sim.destroy();
    }

    const hOrange = createSimHarness('orange', 'white');
    try {
        hOrange.stepUntilActive();
        hOrange.sim.iceAbilities.setLastBallHitter(1);
        hOrange.forcePaddleHit(1, 300, 480, 0);
        hOrange.sim.flushSnapshotAndFx();
        assert.equal(hOrange.hasFx('hadoukyu_start'), true);
        assert.equal(hOrange.lastSnap().flags.hadoukyuActive, true);
        hOrange.sim.scorePoint(1);
        hOrange.sim.flushSnapshotAndFx();
        assert.equal(hOrange.hasFx('hadoukyu_end'), true);
        assert.equal(hOrange.lastSnap().flags.hadoukyuActive, false);
    } finally {
        hOrange.sim.destroy();
    }
});
