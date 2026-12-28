import type { GameScene } from './scene-api';
import type { BallPhysics } from './ball-physics';
import type { AbilityController } from './ability-controller';
import type { TezukaController } from './tezuka-controller';
import {
    COLORS,
    COUNTDOWN_DURATION_MS,
    GAME_HEIGHT,
    GAME_WIDTH,
    MATCH_DURATION_MS,
    RETRO_FONT,
    SERVE_DELAY_MS,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import { emitSparks } from '../../particles';
import { playSfx } from '../../audio/sound';

/** Reloj, marcador, cuenta atrás, desempate y estado del PARTIDO. */
export class MatchController
{
    private serveDelayTimer?: Phaser.Time.TimerEvent;
    private pendingServeDirection: 1 | -1 | null = null;

    constructor (
        private readonly scene: GameScene,
        private readonly physics: BallPhysics,
        private readonly abilities: AbilityController,
        private readonly tezuka: TezukaController
    )
    {
    }

    private showCountdownOverlay (): void
    {
        const s = this.scene;
        // Se fija en el primer update con el tiempo real del reloj (evita desfases en create)
        s.countdownStart = -1;

        // Limpiar elementos previos si existieran
        s.countdownText?.destroy();
        s.countdownBg?.destroy();

        // Fondo oscuro para que el número resalte en el centro
        s.countdownBg = s.add.rectangle(400, 300, 160, 140, 0x000000, 0.85);
        s.countdownBg.setStrokeStyle(2, 0xffffff, 0.4);
        s.countdownBg.setDepth(50);

        // Texto del countdown en el centro de la pantalla
        s.countdownText = s.add.text(400, 300, '3', {
            fontFamily: RETRO_FONT,
            fontSize: 72,
            color: '#ffffff',
        })
        .setOrigin(0.5)
        .setDepth(51);

        if (s.countdownMode === 'serve')
        {
            s.hud.status.setText('');
        }
    }

    public cancelCountdownOverlay (): void
    {
        const s = this.scene;
        s.countdownText?.destroy();
        s.countdownText = undefined;
        s.countdownBg?.destroy();
        s.countdownBg = undefined;
        s.isCountdown = false;
    }

    public clearServeDelayTimer (): void
    {
        if (this.serveDelayTimer)
        {
            this.serveDelayTimer.remove(false);
            this.serveDelayTimer = undefined;
        }
        this.pendingServeDirection = null;
    }

    public hasPendingServeDelay (): boolean
    {
        return Boolean(this.serveDelayTimer && this.pendingServeDirection !== null);
    }

    public startPendingServeCountdown (): void
    {
        const direction = this.pendingServeDirection ?? this.scene.nextServeDirection;
        this.clearServeDelayTimer();
        this.startCountdown(direction);
    }

    public startResumeCountdown (): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isPaused)
        {
            return;
        }

        if (s.isCountdown)
        {
            s.countdownStart = -1;
            s.countdownText?.setText('3');
            return;
        }

        if (this.hasPendingServeDelay())
        {
            this.startPendingServeCountdown();
            return;
        }

        if (s.isServing)
        {
            this.resumeServeCountdown();
            return;
        }

        s.countdownMode = 'resume';
        s.isCountdown = true;
        s.physics.world.pause();
        s.time.paused = true;
        s.tweens.pauseAll();
        s.ballTrail?.update(s.ball.x, s.ball.y, false);
        this.showCountdownOverlay();
    }

    public resumeServeCountdown (): void
    {
        const s = this.scene;
        if (s.isGameOver || s.isPaused)
        {
            return;
        }

        s.countdownMode = 'serve';
        s.isCountdown = true;
        s.physics.world.pause();
        s.time.paused = true;
        s.tweens.pauseAll();
        s.ballTrail?.update(s.ball.x, s.ball.y, false);
        this.showCountdownOverlay();
    }

    public startCountdown (direction: 1 | -1 = 1): void
    {
        const s = this.scene;
        this.clearServeDelayTimer();
        s.countdownMode = 'serve';
        s.isCountdown = true;
        s.isServing = true;
        s.nextServeDirection = direction;
        s.lastServeDirection = direction;
        s.physics.world.resume();
        s.time.paused = false;
        s.tweens.resumeAll();
        this.physics.stopBall();
        this.physics.resetPaddles();
        
        s.tezukaZone.resetRound();
        // Asegurar que no quede ningún cristal activo durante la cuenta atrás ni el saque inicial.
        if (s.iceAbilities.isEnabled())
        {
            s.iceAbilities.shatterAllWithoutRespawn();
        }
        s.iceAbilities.resetRound();
        s.suctionInside = false;
        s.serveInFlight = false;
        s.paddleKiAuraP1?.clear();
        s.paddleKiAuraP2?.clear();
        s.tezukaCyclone?.clear();
        s.worldOfIce.clear();
        s.tannhauserServe.endServe();
        s.fuWind.clear();
        s.hadoukyuAura.end(s.ball);
        s.emitOnlineFx({ type: 'hadoukyu_end' });
        s.emitOnlineFx({ type: 'habu_clear' });
        s.zeroShiki.resetRound();
        s.randomWhiteManager?.resetRound();
        s.yellow.resetRound();
        s.redAbilities.resetRound();
        s.purpleAbilities.resetRound();
        s.brownAbilities.resetRound();
        s.brown.endDisappearingServeVisual();
        s.grayAbilities.resetRound();
        s.gray.resetRound();
        s.blackAbilities.resetRound();
        s.rai.clearEffects();
        s.darkGreenAbilities.resetRound();
        s.darkGreen.resetRound();
        s.entakuAbilities.resetRound();
        s.entaku.resetRound();
        s.zeroShiki.resetRound();
        s.red.clearBloodshotVisual();
        s.whiteHasHit = false;
        s.whitePendingAbility = null;
        this.tezuka.updatePaddleVisuals();

        // En modo 2 vs 2, preparar la habilidad de la paleta blanca para el saque / recepción
        const firstHitter: 1 | 2 = direction === 1 ? 2 : 1;
        if (s.randomWhiteManager?.isEnabled())
        {
            const initialAbility = s.randomWhiteManager.prepareForServe(firstHitter);
            this.abilities.applyWhitePaddleAbility(initialAbility);
        }

        // World of Ice no rellena al iniciar punto; se genera en golpes del
        // rival pasada la mitad, conservando cristales existentes.

        s.ball.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        s.ball.setVisible(true);
        this.showCountdownOverlay();
    }

    public updateCountdown (time: number): void
    {
        const s = this.scene;
        if (s.countdownStart < 0)
        {
            s.countdownStart = time;
        }

        const elapsed = time - s.countdownStart;
        const remaining = COUNTDOWN_DURATION_MS - elapsed;

        if (remaining <= 0)
        {
            const mode = s.countdownMode;
            this.cancelCountdownOverlay();
            s.physics.world.resume();
            s.time.paused = false;
            s.tweens.resumeAll();

            if (mode === 'serve')
            {
                s.isServing = false;
                s.hud.status.setText('');
                this.physics.serveBall(s.nextServeDirection);
            }
            return;
        }

        const secondsLeft = Math.ceil(remaining / 1000);

        if (secondsLeft > 0 && s.countdownText)
        {
            s.countdownText.setText(String(secondsLeft));
        }
    }

    public updateClock (delta: number): void
    {
        const s = this.scene;
        if (s.matchType !== 'classic')
        {
            s.elapsedMs += delta;
            const totalSeconds = Math.floor(s.elapsedMs / 1000);
            const minutes = Math.floor(totalSeconds / 60);
            const seconds = totalSeconds % 60;
            const label = `${minutes}:${seconds.toString().padStart(2, '0')}`;

            if (label !== s.lastTimerLabel)
            {
                s.lastTimerLabel = label;
                s.hud.timer.setText(label);
            }
            return;
        }

        if (s.isSuddenDeath)
        {
            return;
        }

        s.elapsedMs = Math.min(s.elapsedMs + delta, MATCH_DURATION_MS);

        const remainingMs = MATCH_DURATION_MS - s.elapsedMs;
        const totalSeconds = Math.ceil(remainingMs / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        const label = `${minutes}:${seconds.toString().padStart(2, '0')}`;

        if (label !== s.lastTimerLabel)
        {
            s.lastTimerLabel = label;
            s.hud.timer.setText(label);
        }

        if (remainingMs > 0)
        {
            return;
        }

        if (s.player1Score === s.player2Score)
        {
            this.enterSuddenDeath();
        }
        else
        {
            s.finishGame();
        }
    }

    public scorePoint (scorer: 1 | 2): void
    {
        const s = this.scene;
        if (s.isGameOver)
        {
            return;
        }

        if (scorer === 1)
        {
            s.player1Score += 1;
        }
        else
        {
            s.player2Score += 1;
        }

        s.hud.scoreP1.setText(String(s.player1Score));
        s.hud.scoreP2.setText(String(s.player2Score));
        playSfx(s, 'score');
        s.emitOnlineFx({ type: 'sfx', key: 'score' });
        s.isServing = true;
        this.physics.stopBall();
        s.cameras.main.shake(100, 0.0025);
        s.emitOnlineFx({ type: 'shake', duration: 100, intensity: 0.0025 });

        // Chispas de gol en el centro
        emitSparks(s.sparkEmitter, GAME_WIDTH / 2, GAME_HEIGHT / 2, COLORS.timer, 15);
        s.emitOnlineFx({ type: 'sparks', x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2, color: COLORS.timer, count: 15 });

        // World of Ice: romper todos los cristales al anotarse un punto para que
        // nunca permanezcan durante el saque inicial de la paleta celeste.
        if (s.iceAbilities.isEnabled())
        {
            const brokenCrystals = s.iceAbilities.shatterAllWithoutRespawn();
            for (const bc of brokenCrystals)
            {
                s.worldOfIce.playShatter(bc.x, bc.y);
                s.emitOnlineFx({ type: 'ice_shatter', x: bc.x, y: bc.y });
            }
            if (brokenCrystals.length > 0)
            {
                playSfx(s, 'ice_crush');
                s.emitOnlineFx({ type: 'sfx', key: 'ice_crush' });
            }
        }

        if (s.randomWhiteManager?.isEnabled())
        {
            s.randomWhiteManager.resetRound();
        }

        // El clon de Synchro no debe sobrevivir al final del punto.
        s.yellow.resetRound();
        s.redAbilities.onPointScored(scorer);
        s.purpleAbilities.onPointScored();
        s.emitOnlineFx({ type: 'habu_clear' });
        s.emitOnlineFx({ type: 'hadoukyu_end' });
        s.brownAbilities.onPointScored();
        s.brown.endDisappearingServeVisual();
        s.grayAbilities.onPointScored();
        s.gray.resetRound();
        s.blackAbilities.onPointScored();
        s.rai.clearEffects();
        s.darkGreenAbilities.onPointScored();
        s.darkGreen.resetRound();
        s.entakuAbilities.onPointScored();
        s.entaku.resetRound();
        s.zeroShiki.resetRound();
        s.red.clearBloodshotVisual();

        if (s.isSuddenDeath)
        {
            s.finishGame();
            return;
        }

        if (s.matchType === 'best_of_3')
        {
            if (s.player1Score >= 3 || s.player2Score >= 3)
            {
                s.finishGame();
                return;
            }
            this.updateMatchHudStatus();
        }
        else if (s.matchType === 'tennis')
        {
            const maxScore = Math.max(s.player1Score, s.player2Score);
            const diff = Math.abs(s.player1Score - s.player2Score);

            if (maxScore >= 6 && diff >= 2)
            {
                s.finishGame();
                return;
            }
            this.updateMatchHudStatus();
        }

        s.ball.setVisible(false);

        // Alternancia estricta: después de cada punto sirve quien NO sirvió el anterior.
        // Importa sin importar quién va ganando.
        const serverDirection: 1 | -1 = s.lastServeDirection === 1 ? -1 : 1;
        s.lastServeDirection = serverDirection;

        this.clearServeDelayTimer();
        this.pendingServeDirection = serverDirection;
        this.serveDelayTimer = s.time.delayedCall(SERVE_DELAY_MS, () => {
            this.serveDelayTimer = undefined;
            this.pendingServeDirection = null;
            if (!s.isGameOver)
            {
                this.startCountdown(serverDirection);
            }
        });
    }

    public updateMatchHudStatus (): void
    {
        const s = this.scene;
        const prefix = s.mode === 'online' ? 'ONLINE' : (s.mode === 'cpu' ? 'VS CPU' : 'VS LOCAL');
        if (s.matchType === 'best_of_3')
        {
            if (s.player1Score === 2 && s.player2Score === 2)
            {
                s.hud.status.setText(`${prefix}  DECIDING POINT`);
                s.hud.status.setColor('#ff4d00');
            }
            else if (s.player1Score === 2)
            {
                s.hud.status.setText(`${prefix}  MATCH POINT P1`);
                s.hud.status.setColor('#c8ff00');
            }
            else if (s.player2Score === 2)
            {
                s.hud.status.setText(`${prefix}  MATCH POINT P2`);
                s.hud.status.setColor('#c8ff00');
            }
            else
            {
                s.hud.status.setText(`${prefix}  FIRST TO 3`);
                s.hud.status.setColor('#888888');
            }
        }
        else if (s.matchType === 'tennis')
        {
            const p1 = s.player1Score;
            const p2 = s.player2Score;

            if (p1 >= 5 && p2 >= 5)
            {
                if (p1 === p2)
                {
                    s.hud.status.setText(`${prefix}  DEUCE`);
                    s.hud.status.setColor('#ffe600');
                }
                else if (p1 === p2 + 1)
                {
                    s.hud.status.setText(`${prefix}  ADVANTAGE P1`);
                    s.hud.status.setColor('#c8ff00');
                }
                else if (p2 === p1 + 1)
                {
                    s.hud.status.setText(`${prefix}  ADVANTAGE P2`);
                    s.hud.status.setColor('#c8ff00');
                }
            }
            else if (p1 === 5 && p2 < 5)
            {
                s.hud.status.setText(`${prefix}  SET POINT P1`);
                s.hud.status.setColor('#c8ff00');
            }
            else if (p2 === 5 && p1 < 5)
            {
                s.hud.status.setText(`${prefix}  SET POINT P2`);
                s.hud.status.setColor('#c8ff00');
            }
            else
            {
                s.hud.status.setText(`${prefix}  TENNIS`);
                s.hud.status.setColor('#888888');
            }
        }
    }

    public enterSuddenDeath (): void
    {
        const s = this.scene;
        s.isSuddenDeath = true;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        body.setMaxVelocity(SUDDEN_DEATH_MAX_SPEED * 1.2, SUDDEN_DEATH_MAX_SPEED * 1.2);

        s.hud.timer.setText('SUDDEN DEATH');
        s.hud.timer.setFontSize(14);
        s.hud.timer.setFontFamily(RETRO_FONT);
        s.hud.timer.setColor('#ff4d00');
        s.hud.status.setText('NEXT POINT WINS');
        s.hud.status.setColor('#ff4d00');
        s.cameras.main.flash(180, 255, 77, 0);
    }
}
