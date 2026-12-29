import { BlendModes } from 'phaser';
import { playSfx, setAudioSuppressed } from '../audio/sound';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameplay';
import type { GameFxEvent, GameSnapshotPayload } from './client';
import { EighthConsciousnessBurst } from '../effects/eighth-consciousness-burst';
import { EighthConsciousnessEffect } from '../effects/eighth-consciousness';
import { EntakuVisuals, type EntakuVisualPhase } from '../effects/entaku-visuals';
import { FuWindEffect } from '../effects/fu-wind';
import { HadoukyuAuraEffect } from '../effects/hadoukyu-aura';
import { BigBangVisuals } from '../effects/big-bang-visuals';
import { GuestHabuController } from './guest-habu';
import { KaFireEffect } from '../effects/ka-fire';
import { MoonVolleyEffect } from '../effects/moon-volley';
import { PaddleKiAura } from '../effects/paddle-aura';
import { RaiLightningRenderer, type LightningBolt, type RaiTrailPoint } from '../effects/rai-lightning';
import { SpinServeEffect } from '../effects/spin-serve';
import { TezukaCycloneEffect } from '../effects/tezuka-cyclone';
import { WorldOfIceEffect } from '../effects/world-of-ice';
import { emitSparks } from '../particles';
import { GuestZeroShikiVisual } from './guest-zero-shiki';

const EYE_TEX_KEY = 'guest-yips-eye-blink';
const EYE_W = 400;
const EYE_H = 300;
const EMPTY_CRYSTALS: Array<{ x: number; y: number; rotation: number; pulse: number }> = [];

/**
 * Reproductor de efectos visuales y SFX en el cliente Invitado.
 * Mantiene `OnlineGuestGame.ts` conciso y por debajo del límite de 500 líneas.
 */
export class GuestFxPlayer
{
    private readonly worldOfIce: WorldOfIceEffect;
    private readonly hadoukyu: HadoukyuAuraEffect;
    private hadoukyuActive = false;
    private readonly kaFire: KaFireEffect;
    private readonly fuWind: FuWindEffect;
    private readonly raiRenderer: RaiLightningRenderer;
    private readonly raiGraphics: Phaser.GameObjects.Graphics;
    private raiBolts: LightningBolt[] = [];
    private raiTrail: RaiTrailPoint[] = [];
    private raiElapsedMs = 0;
    private raiDirty = false;
    private synchroDirty = false;
    private tezukaDirty = false;

    private readonly guestHabu: GuestHabuController;
    private readonly bigBang: BigBangVisuals;
    private readonly entaku: EntakuVisuals;
    private entakuPhase: EntakuVisualPhase = 'idle';
    private readonly eighthBurst: EighthConsciousnessBurst;
    private readonly eighthGhosts: EighthConsciousnessEffect;
    private readonly moonVolley: MoonVolleyEffect;
    private readonly spinServe: SpinServeEffect;
    private spinKnuckle = false;
    private readonly tezukaCyclone: TezukaCycloneEffect;
    private readonly clonePool: Array<{ img: Phaser.GameObjects.Image; aura: PaddleKiAura }> = [];
    private readonly synchroAura: PaddleKiAura;
    private readonly synchroImg: Phaser.GameObjects.Image;
    private readonly zeroVisual: GuestZeroShikiVisual;
    private crystalPulse = 0;

    private eyeTex?: Phaser.Textures.CanvasTexture;
    private eyeOverlay?: Phaser.GameObjects.Image;
    private blinking = false;
    private blinkMs = 0;

    constructor (
        private readonly scene: Phaser.Scene,
        private readonly ball: Phaser.Physics.Arcade.Image,
        private readonly sparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter | undefined,
        synchroOwner: 1 | 2
    )
    {
        this.worldOfIce = new WorldOfIceEffect(scene);
        this.hadoukyu = new HadoukyuAuraEffect(scene);
        this.kaFire = new KaFireEffect(scene);
        this.fuWind = new FuWindEffect(scene);
        this.raiRenderer = new RaiLightningRenderer();
        this.raiGraphics = scene.add.graphics().setDepth(6.2).setBlendMode(BlendModes.ADD);
        this.guestHabu = new GuestHabuController(scene);
        this.bigBang = new BigBangVisuals(scene);
        this.entaku = new EntakuVisuals(scene);
        this.eighthBurst = new EighthConsciousnessBurst(scene);
        this.eighthGhosts = new EighthConsciousnessEffect(scene);
        this.moonVolley = new MoonVolleyEffect(scene);
        this.spinServe = new SpinServeEffect(scene);
        this.tezukaCyclone = new TezukaCycloneEffect(scene);
        this.zeroVisual = new GuestZeroShikiVisual(scene);

        this.synchroImg = scene.add.image(400, 300, synchroOwner === 1 ? 'neon-paddle-p1' : 'neon-paddle-p2');
        this.synchroImg.setDepth(4).setAlpha(0.82).setVisible(false);
        this.synchroAura = new PaddleKiAura(scene, 'yellow');
    }

    public applySnapshot (
        snap: GameSnapshotPayload,
        delta: number,
        leftPaddle: Phaser.Physics.Arcade.Image,
        rightPaddle: Phaser.Physics.Arcade.Image
    ): void
    {
        setAudioSuppressed(snap.flags.audioSuppressed);

        this.crystalPulse += delta * 0.004;
        const crystalList = snap.crystals.length === 0
            ? EMPTY_CRYSTALS
            : snap.crystals.map((c, idx) => ({
                x: c.x,
                y: c.y,
                rotation: 0,
                pulse: this.crystalPulse + idx * 0.8,
            }));
        this.worldOfIce.renderCrystals(crystalList, delta);
        this.worldOfIce.updateShatter(delta);

        if (snap.p1.frozen)
        {
            this.worldOfIce.renderFreezeBlock(leftPaddle.x, leftPaddle.y, delta);
        }
        else if (snap.p2.frozen)
        {
            this.worldOfIce.renderFreezeBlock(rightPaddle.x, rightPaddle.y, delta);
        }
        else
        {
            this.worldOfIce.clearFreezeBlock();
        }

        this.syncClones(snap.darkGreenClones, delta);

        if (snap.synchro?.active)
        {
            const nextKey = snap.synchro.owner === 1 ? 'neon-paddle-p1' : 'neon-paddle-p2';
            if (this.synchroImg.texture.key !== nextKey) this.synchroImg.setTexture(nextKey);
            this.synchroImg.setPosition(snap.synchro.x, snap.synchro.y).setVisible(true);
            this.synchroAura.update(this.synchroImg as unknown as Phaser.Physics.Arcade.Image, true, false, delta);
            this.synchroDirty = true;
        }
        else if (this.synchroDirty)
        {
            this.synchroDirty = false;
            this.synchroImg.setVisible(false);
            this.synchroAura.clear();
        }

        this.guestHabu.update(snap, delta, this.ball);
        const bbBallVis = snap.ball.visible && !snap.flags.ballHidden && !snap.isServing;
        if (snap.isServing || snap.countdown.active) this.bigBang.clear();
        else this.bigBang.update(delta, Boolean(snap.flags.bigBangActive) && bbBallVis, this.ball.x, this.ball.y, snap.ball.vx, snap.ball.vy, Boolean(snap.flags.bigBangBoosted));

        const ballVis = snap.ball.visible && !snap.flags.ballHidden && !snap.isServing;
        const isKnuckle = Boolean(snap.flags.knuckleActive);
        if (isKnuckle !== this.spinKnuckle) {
            this.spinKnuckle = isKnuckle;
            if (ballVis) this.spinServe.begin(this.ball.x, this.ball.y, isKnuckle ? 0xff3333 : 0xffe600);
        }
        this.spinServe.update(this.ball.x, this.ball.y, delta, ballVis);
        this.moonVolley.update(this.ball.x, this.ball.y, delta, snap.flags.moonVolleyActive);
        this.kaFire.update(delta, snap.flags.kaActive && ballVis, this.ball.x, this.ball.y, snap.ball.vx, snap.ball.vy);
        this.fuWind.update(delta, this.ball.x, this.ball.y);
        if (snap.flags.hadoukyuActive) {
            if (!this.hadoukyuActive) { this.hadoukyuActive = true; this.hadoukyu.begin(this.ball, snap.ball.vx, snap.ball.vy); }
            this.hadoukyu.update(delta, this.ball, snap.ball.vx, snap.ball.vy);
        } else if (this.hadoukyuActive) {
            this.hadoukyuActive = false;
            this.hadoukyu.end(this.ball);
        }
        this.updateRai(delta, snap.flags.raiActive);
        this.eighthBurst.update(delta);
        this.eighthGhosts.update(delta, leftPaddle, rightPaddle);

        if (snap.tezuka && snap.tezuka.proximity > 0 && !snap.isServing && !snap.countdown.active) {
            const tp = snap.tezuka.player === 1 ? leftPaddle : rightPaddle;
            this.tezukaCyclone.update(tp, this.ball, snap.tezuka.proximity, delta, 200);
            this.tezukaDirty = true;
        } else if (this.tezukaDirty) {
            this.tezukaDirty = false;
            this.tezukaCyclone.clearZone();
        }
        this.tezukaCyclone.updatePhantomBurst(delta);

        if (snap.entaku?.phase === 'charging') {
            if (this.entakuPhase !== 'charging') {
                this.entakuPhase = 'charging';
                this.entaku.startCharge(snap.entaku.originX, snap.entaku.originY);
            }
            this.entaku.update(delta, 'charging', snap.entaku.originX, snap.entaku.originY, snap.entaku.chargeProgress, 0);
        } else if (snap.entaku?.phase === 'launched') {
            if (this.entakuPhase !== 'launched') {
                this.entakuPhase = 'launched';
                this.entaku.triggerLaunch(snap.entaku.originX, snap.entaku.originY, snap.entaku.vx, snap.entaku.vy);
            }
            this.entaku.update(delta, 'launched', this.ball.x, this.ball.y, 1, snap.entaku.flightProgress);
        } else if (this.entakuPhase !== 'idle') {
            this.entakuPhase = 'idle';
            this.entaku.clear();
        } else {
            this.entaku.update(delta, 'idle', this.ball.x, this.ball.y);
        }

        this.zeroVisual.update(delta, snap.flags.zeroShikiActive, this.ball.x, this.ball.y);

        if (this.blinking)
        {
            this.updateBlink(delta);
        }
    }

    public playEvents (events: GameFxEvent[], leftPaddle: Phaser.Physics.Arcade.Image, rightPaddle: Phaser.Physics.Arcade.Image): void
    {
        for (const ev of events)
        {
            switch (ev.type)
            {
                case 'sfx':
                    playSfx(this.scene, ev.key);
                    break;
                case 'sparks':
                    emitSparks(this.sparkEmitter, ev.x, ev.y, ev.color, ev.count);
                    break;
                case 'shake':
                    this.scene.cameras.main.shake(ev.duration, ev.intensity);
                    break;
                case 'flash':
                    this.scene.cameras.main.flash(ev.duration, ev.r, ev.g, ev.b);
                    break;
                case 'yips_blink':
                    this.startBlink();
                    break;
                case 'ice_shatter':
                    this.worldOfIce.playShatter(ev.x, ev.y);
                    break;
                case 'fu_wind':
                    this.fuWind.playSlash(ev.x, ev.y, ev.vx, ev.vy);
                    break;
                case 'ka_ignite':
                    this.kaFire.playIgnite(ev.x, ev.y, ev.vx, ev.vy);
                    break;
                case 'hadoukyu_start':
                    this.hadoukyuActive = true;
                    this.hadoukyu.begin(this.ball, ev.vx, ev.vy);
                    break;
                case 'hadoukyu_end':
                    this.hadoukyuActive = false;
                    this.hadoukyu.end(this.ball);
                    break;
                case 'rai_teleport': {
                    const paddle = ev.player === 1 ? leftPaddle : rightPaddle;
                    const side: -1 | 1 = ev.player === 1 ? 1 : -1;
                    this.raiBolts.push(
                        { x: paddle.x, y: ev.fromY, lifeMs: 420, maxLifeMs: 420, ageMs: 0, side, seed: Math.random() * 1000 },
                        { x: paddle.x, y: ev.toY, lifeMs: 420, maxLifeMs: 420, ageMs: 0, side, seed: Math.random() * 1000 }
                    );
                    break;
                }
                case 'rai_shot':
                    this.raiBolts.push(
                        { x: ev.x, y: ev.y, lifeMs: 420, maxLifeMs: 420, ageMs: 0, side: 1, seed: Math.random() * 1000 },
                        { x: ev.x + 6, y: ev.y - 8, lifeMs: 315, maxLifeMs: 315, ageMs: 0, side: -1, seed: Math.random() * 1000 }
                    );
                    this.raiTrail.length = 0;
                    this.raiTrail.push({ x: ev.x, y: ev.y, ageMs: 0, maxAgeMs: 450 });
                    break;
                case 'phantom':
                    this.spawnPhantom(ev.x, ev.y, ev.color);
                    break;
                case 'eighth_spawn': {
                    this.eighthBurst.trigger(ev.x, ev.y, ev.vx, ev.vy);
                    const fakeSource = {
                        x: ev.x,
                        y: ev.y,
                        scaleX: this.ball.scaleX,
                        scaleY: this.ball.scaleY,
                        tintTopLeft: this.ball.tintTopLeft,
                        blendMode: this.ball.blendMode,
                    } as Phaser.GameObjects.Image;
                    const fakeBody = {
                        velocity: { x: ev.vx, y: ev.vy },
                        setVelocity: () => {},
                    } as unknown as Phaser.Physics.Arcade.Body;
                    this.eighthGhosts.spawn(fakeSource, fakeBody, ev.seed);
                    break;
                }
                case 'eighth_clear':
                    this.eighthGhosts.clear();
                    break;
                case 'habu_flash':
                    this.guestHabu.spawnFallbackFlash(ev.x, ev.y, ev.radius);
                    break;
                case 'habu_clear':
                    this.guestHabu.clear();
                    break;
                case 'big_bang_burst':
                    this.bigBang.playBurst(ev.x, ev.y, ev.vx, ev.vy, ev.kind);
                    break;
                case 'entaku_charge':
                    if (this.entakuPhase !== 'charging') {
                        this.entakuPhase = 'charging';
                        this.entaku.startCharge(ev.x, ev.y);
                    }
                    break;
                case 'entaku_launch':
                    if (this.entakuPhase !== 'launched') {
                        this.entakuPhase = 'launched';
                        this.entaku.triggerLaunch(ev.x, ev.y, ev.vx ?? ev.dir, ev.vy ?? 0);
                    }
                    break;
                case 'entaku_clear':
                    this.entakuPhase = 'idle';
                    this.entaku.clear();
                    break;
                case 'zero_shiki_start':
                    this.zeroVisual.start(ev.x, ev.y, ev.dir);
                    break;
                case 'zero_shiki_clear':
                    this.zeroVisual.clear();
                    break;
                case 'tezuka_pulse':
                    this.tezukaCyclone.triggerEntryPulse(ev.x, ev.y);
                    break;
                default:
                    break;
            }
        }
    }

    private updateRai (delta: number, raiActive: boolean): void
    {
        this.raiElapsedMs += delta;
        if (raiActive)
        {
            this.raiTrail.push({ x: this.ball.x, y: this.ball.y, ageMs: 0, maxAgeMs: 360 });
            if (this.raiTrail.length > 24) this.raiTrail.shift();
        }
        for (let i = this.raiBolts.length - 1; i >= 0; i--)
        {
            this.raiBolts[i].lifeMs -= delta;
            this.raiBolts[i].ageMs += delta;
            if (this.raiBolts[i].lifeMs <= 0) this.raiBolts.splice(i, 1);
        }
        for (let i = this.raiTrail.length - 1; i >= 0; i--)
        {
            this.raiTrail[i].ageMs += delta;
            if (this.raiTrail[i].ageMs >= this.raiTrail[i].maxAgeMs) this.raiTrail.splice(i, 1);
        }
        if (this.raiBolts.length > 0 || this.raiTrail.length > 0)
        {
            this.raiDirty = true;
            this.raiRenderer.draw(this.raiGraphics, this.raiBolts, this.raiTrail, this.raiElapsedMs);
        }
        else if (this.raiDirty)
        {
            this.raiDirty = false;
            this.raiGraphics.clear();
        }
    }

    private spawnPhantom (x: number, y: number, color: number): void
    {
        const rnd = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
        for (let i = 0; i < 16; i++)
        {
            const px = x + rnd(-10, 10);
            const py = y + rnd(-14, 14);
            const p = this.scene.add.rectangle(px, py, rnd(2, 4), rnd(2, 4), color, 0.9).setDepth(40);
            this.scene.tweens.add({
                targets: p,
                x: px + rnd(-24, 24),
                y: py + rnd(-24, 24),
                alpha: 0,
                scale: 0.2,
                duration: rnd(220, 480),
                ease: 'Quad.Out',
                onComplete: () => p.destroy(),
            });
        }
    }

    private syncClones (clones: GameSnapshotPayload['darkGreenClones'], delta: number): void
    {
        while (this.clonePool.length < clones.length)
        {
            const img = this.scene.add.image(0, 0, 'neon-paddle-p1').setDepth(4).setAlpha(0.9).setVisible(false);
            const aura = new PaddleKiAura(this.scene, 'dark_green');
            this.clonePool.push({ img, aura });
        }
        for (let i = 0; i < this.clonePool.length; i++)
        {
            const item = this.clonePool[i];
            if (i < clones.length)
            {
                const c = clones[i];
                item.img.setTexture(c.owner === 1 ? 'neon-paddle-p1' : 'neon-paddle-p2');
                item.img.setPosition(c.x, c.y).setVisible(true);
                item.aura.update(item.img as unknown as Phaser.Physics.Arcade.Image, true, false, delta);
            }
            else
            {
                item.img.setVisible(false);
                item.aura.clear();
            }
        }
    }

    private startBlink (): void
    {
        if (this.blinking) return;
        if (!this.eyeOverlay || !this.eyeTex)
        {
            if (this.scene.textures.exists(EYE_TEX_KEY)) this.scene.textures.remove(EYE_TEX_KEY);
            const created = this.scene.textures.createCanvas(EYE_TEX_KEY, EYE_W, EYE_H);
            if (!created) return;
            this.eyeTex = created;
            this.eyeOverlay = this.scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, EYE_TEX_KEY)
                .setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(30).setVisible(false);
        }
        this.blinking = true;
        this.blinkMs = 0;
        this.eyeOverlay.setVisible(true);
    }

    private updateBlink (delta: number): void
    {
        const duration = 700;
        this.blinkMs += delta;
        if (this.blinkMs >= duration)
        {
            this.blinking = false;
            this.eyeOverlay?.setVisible(false);
            return;
        }
        const tex = this.eyeTex;
        if (!tex) return;
        const holdMs = 85;
        const closeMs = (duration - holdMs) * 0.4;
        const openMs = (duration - holdMs) * 0.6;
        let openness = 0;
        if (this.blinkMs < closeMs) openness = 1 - Math.pow(this.blinkMs / closeMs, 3);
        else if (this.blinkMs >= closeMs + holdMs) openness = 1 - Math.pow(1 - Math.min(1, (this.blinkMs - closeMs - holdMs) / openMs), 3);

        const ctx = tex.context;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, EYE_W, EYE_H);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, EYE_W, EYE_H);
        if (openness > 0.015)
        {
            const r = Math.max(EYE_W, EYE_H) * 0.68 * Math.pow(openness, 0.88);
            ctx.globalCompositeOperation = 'destination-out';
            const grad = ctx.createRadialGradient(EYE_W * 0.5, EYE_H * (0.5 + 0.08 * (1 - openness)), r * 0.36, EYE_W * 0.5, EYE_H * (0.5 + 0.08 * (1 - openness)), r);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(0.7, 'rgba(0,0,0,0.7)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(EYE_W * 0.5, EYE_H * (0.5 + 0.08 * (1 - openness)), r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        tex.refresh();
    }

    public destroy (): void
    {
        setAudioSuppressed(false);
        this.worldOfIce.destroy();
        this.hadoukyu.destroy(this.ball);
        this.kaFire.destroy();
        this.fuWind.destroy();
        this.raiGraphics.destroy();
        this.guestHabu.destroy();
        this.bigBang.destroy();
        this.entaku.destroy();
        this.eighthBurst.destroy();
        this.eighthGhosts.destroy();
        this.moonVolley.destroy();
        this.spinServe.destroy();
        this.tezukaCyclone.destroy();
        this.synchroAura.destroy();
        this.synchroImg.destroy();
        this.zeroVisual.destroy();
        for (const item of this.clonePool)
        {
            item.aura.destroy();
            item.img.destroy();
        }
        this.eyeOverlay?.destroy();
        this.eyeTex = undefined;
    }
}
