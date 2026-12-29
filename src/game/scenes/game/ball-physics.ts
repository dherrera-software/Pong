import { PhaserMath } from '../../utils/phaser-lite';
import type { GameScene } from './scene-api';
import type { AbilityController } from './ability-controller';
import { getCyanIcePlayer, getNaturalIceOwner, getWhiteHiddenIcePlayer } from './ice-ownership';
import {
    BALL_BASE_SPEED,
    BALL_MAX_SPEED,
    BALL_RADIUS,
    BALL_SPEED_STEP,
    BOUNCES_PER_SPEED_LEVEL,
    COLORS,
    GAME_HEIGHT,
    GAME_WIDTH,
    MAX_BOUNCE_ANGLE,
    PADDLE_HEIGHT,
    PADDLE_WIDTH,
    SUDDEN_DEATH_MAX_SPEED
} from '../../config/gameplay';
import { resetPaddles } from '../../logic/court';
import { emitSparks } from '../../particles';
import { playSfx } from '../../audio/sound';
import { ABILITIES } from '../../config/abilities';
import { PinkTrajectory } from './pink-trajectory';

/** F+�sica de paletas, paredes, saque y progresi+�n de velocidad de la bola. */
export class BallPhysics
{
    // Wonder Castle: se activa al golpear la paleta rosa y se desactiva cuando
    // el rival provoca un rebote de la bola contra la pared.
    private opponentWallBounce = false;

    // Curva/paseo de las habilidades de la paleta rosa
    // (Iron Pole Strike, Tightrope Walking y Temporal Difference Hell).
    public readonly pinkTrajectory = new PinkTrajectory();
    private phantomAnimating = false;
    /** Hadoukyū (naranja): boost activo, dueño y velocidad lanzada. */
    private hadoukyuBoostPct = 0;
    private hadoukyuOwner: 1 | 2 | null = null;
    private hadoukyuLaunchedSpeed = 0;
    private hadoukyuShotActive = false;
    /** Rai Shot (negra): boost activo para reducirlo al devolver. */
    private raiShotBoostPct = 0;
    private raiShotOwner: 1 | 2 | null = null;
    /** Higuma Otoshi: tope de velocidad elevado temporalmente (sin cap normal). */
    private higumaMaxVelRaised = false;

    constructor (
        private readonly scene: GameScene,
        private readonly abilities: AbilityController
    )
    {
    }

    public resetPaddles (): void
    {
        const s = this.scene;
        resetPaddles(s.leftPaddle, s.rightPaddle);
    }

    public updateWalls (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const velocityY = body.velocity.y;

        // Tannh�user elimina el rebote vertical: al tocar una pared, la pelota
        // queda dentro del campo y contin�a horizontalmente hacia la otra paleta.
        if (s.iceAbilities.isTannhauserServeActive())
        {
            if (s.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
            {
                s.ball.setY(BALL_RADIUS);
                body.setVelocityY(0);
            }
            else if (s.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
            {
                s.ball.setY(GAME_HEIGHT - BALL_RADIUS);
                body.setVelocityY(0);
            }
            return;
        }

        const isPinkActive = this.isPinkAbilityActive();
        const lastHitter = s.iceAbilities.getLastBallHitter();
        const lastHitterIsPink = lastHitter !== null
            && (lastHitter === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'pink';
        // Temporal Difference Hell no act�a mientras el tiro especial de
        // Tightrope Walking (paseo + arco) siga en curso.
        const temporalActive = isPinkActive && lastHitterIsPink
            && !this.pinkTrajectory.isIronPoleStrikeShotActive()
            && s.getPinkTemporalDifferenceHellActive();
        const ironPoleArmed = isPinkActive && lastHitterIsPink
            && !this.pinkTrajectory.isTightropeShotActive()
            && s.getPinkIronPoleStrikeActive();

        if (s.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
        {
            s.ball.setY(BALL_RADIUS);
            // Zero Shiki (verde esmeralda): máxima prioridad, cancela cualquier otro efecto.
            if (s.zeroShiki.isActive())
            {
                body.setVelocityY(0);
                return;
            }
            if (s.zeroShiki.tryActivateOnWall(s.ball, body, 1))
            {
                this.cancelImprintedBallEffects();
                this.registerBounce();
                return;
            }
            const inZone = this.pinkTrajectory.isInZone(s.ball.x);
            const ironPoleTrigger = ironPoleArmed && inZone;
            const phantom = this.applyRedPhantomBall(body, 1);
            const tsubameSlide = !phantom && s.brownAbilities.isTsubameActive() && s.brown.applyTsubameWallSlide(body);
            const hakugeiHandled = !phantom && !tsubameSlide && s.brownAbilities.isHakugeiActive() && s.brown.onHakugeiWallBounce(body, 1);
            if (!phantom && !tsubameSlide && !hakugeiHandled) {
                this.resolveWallBounce(body, 1, temporalActive, ironPoleTrigger);
            }
            if (ironPoleTrigger)
            {
                // Se activa una vez: desarmar para el siguiente golpe de paleta.
                s.setPinkIronPoleStrikeActive(false);
            }
            // Solo el rebote provocado por el rival desactiva Wonder Castle.
            if (lastHitter !== null && !lastHitterIsPink)
            {
                this.opponentWallBounce = true;
            }
            // Tsubame Gaeshi no rebota en pared; +20% velocidad; no cuenta como rebote.
            if (!tsubameSlide)
            {
                this.registerBounce();
                this.applyTannhauserWallBoost();
                this.applyKnuckleServeWallBounce(body);
                this.applyBigBangWallBounce(body);
                this.handleRedWallBounce();
                this.handleHadoukyuWallBounce(body);
                this.cancelHabuOnWall(body, true);
                s.entaku.onWallBounce(body, true);
                s.tezukaZone.registerWallHit();
                s.iceAbilities.halveFreezeTimer();
                s.yellow.endMoonVolley();
                s.yellowAbilities.activateArmedSpin();
            }
        }

        if (s.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
        {
            s.ball.setY(GAME_HEIGHT - BALL_RADIUS);
            // Zero Shiki (verde esmeralda): máxima prioridad, cancela cualquier otro efecto.
            if (s.zeroShiki.isActive())
            {
                body.setVelocityY(0);
                return;
            }
            if (s.zeroShiki.tryActivateOnWall(s.ball, body, -1))
            {
                this.cancelImprintedBallEffects();
                this.registerBounce();
                return;
            }
            const inZone = this.pinkTrajectory.isInZone(s.ball.x);
            const ironPoleTrigger = ironPoleArmed && inZone;
            const phantom = this.applyRedPhantomBall(body, -1);
            const tsubameSlide = !phantom && s.brownAbilities.isTsubameActive() && s.brown.applyTsubameWallSlide(body);
            const hakugeiHandled = !phantom && !tsubameSlide && s.brownAbilities.isHakugeiActive() && s.brown.onHakugeiWallBounce(body, -1);
            if (!phantom && !tsubameSlide && !hakugeiHandled) {
                this.resolveWallBounce(body, -1, temporalActive, ironPoleTrigger);
            }
            if (ironPoleTrigger)
            {
                // Se activa una vez: desarmar para el siguiente golpe de paleta.
                s.setPinkIronPoleStrikeActive(false);
            }
            // Solo el rebote provocado por el rival desactiva Wonder Castle.
            if (lastHitter !== null && !lastHitterIsPink)
            {
                this.opponentWallBounce = true;
            }
            // Tsubame Gaeshi no rebota en pared; +20% velocidad; no cuenta como rebote.
            if (!tsubameSlide)
            {
                this.registerBounce();
                this.applyTannhauserWallBoost();
                this.applyKnuckleServeWallBounce(body);
                this.applyBigBangWallBounce(body);
                this.handleRedWallBounce();
                this.handleHadoukyuWallBounce(body);
                this.cancelHabuOnWall(body, false);
                s.entaku.onWallBounce(body, false);
                s.tezukaZone.registerWallHit();
                s.iceAbilities.halveFreezeTimer();
                s.yellow.endMoonVolley();
                s.yellowAbilities.activateArmedSpin();
            }
        }
    }

    /**
     * El Habu pierde su efecto al tocar una pared. La bola vuelve a una
     * trayectoria normal (dirección original del golpe) para que no quede
     * rebotando en vertical ni salga del campo.
     */
    private cancelHabuOnWall (body: Phaser.Physics.Arcade.Body, top: boolean): void
    {
        const s = this.scene;
        const hadHabu = s.purpleAbilities.isHabuActive() || s.purpleAbilities.isHabuArmed();
        const base = s.purpleAbilities.getHabuBase();
        s.purpleAbilities.endHabu();
        if (!hadHabu || base.speed <= 0) return;

        const speed = Math.min(base.speed, BALL_MAX_SPEED);
        const dx = base.vx / base.speed;
        let dy = base.vy / base.speed;
        // Rebote vertical alejándose de la pared tocada.
        if (top ? dy < 0 : dy > 0) {
            dy = -dy;
        }
        body.setVelocity(dx * speed, dy * speed);
        s.currentBallSpeed = speed;
    }

    private isPinkAbilityActive (): boolean
    {
        const s = this.scene;
        return s.paddleSkinP1 === 'pink' || s.paddleSkinP2 === 'pink';
    }

    /**
     * Sentido horizontal hacia el rival del �ltimo jugador que golpe�. Si no
     * hay registro, se conserva el sentido actual de la bola.
     */
    private getHorizontalSignTowardRival (): 1 | -1
    {
        const s = this.scene;
        const lastHitter = s.iceAbilities.getLastBallHitter();
        if (lastHitter === 1)
        {
            return 1;
        }
        if (lastHitter === 2)
        {
            return -1;
        }
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        return body.velocity.x >= 0 ? 1 : -1;
    }

    /** �El rival provoc� un rebote de pared desde el �ltimo golpe rosa? */
    public isOpponentWallBounceActive (): boolean
    {
        return this.opponentWallBounce;
    }

    /**
     * Refleja la pelota contra una pared.
     * - Tightrope Walking: si se activa en zona roja, la bola camina sobre la
     *   red y luego sale en arco hacia el rival.
     * - Temporal Difference Hell: en cualquier rebote de pared, arco progresivo
     *   hacia el rival (misma curva que Tightrope Walking).
     * - Tezuka Phantom: conserva su comportamiento existente.
     */
    public resolveWallBounce (
        body: Phaser.Physics.Arcade.Body,
        direction: 1 | -1,
        temporalDiffHellActive = false,
        ironPoleTrigger = false
    ): void
    {
        const s = this.scene;
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const horizontalSign = this.getHorizontalSignTowardRival();

        // Iron Pole Strike: caso especial de la zona central. La bola se pega a
        // la red y "camina" por ella antes de salir hacia el rival.
        if (ironPoleTrigger)
        {
            this.pinkTrajectory.startWalk(s.ball, body, direction, horizontalSign);
            return;
        }

        // Cualquier otro rebote de pared termina la curva en curso.
        this.pinkTrajectory.endCurve();

        // Temporal Difference Hell: la misma curva de Tightrope Walking pero en
        // cada rebote de pared, mientras la �ltima en golpear sea la rosa.
        if (temporalDiffHellActive && !s.tezukaZone.shouldApplyPhantomBounce())
        {
            this.pinkTrajectory.startHellBounce(body, direction, horizontalSign);
            return;
        }

        if (!s.tezukaZone.shouldApplyPhantomBounce())
        {
            body.setVelocityY(direction * Math.abs(body.velocity.y));
            return;
        }

        const newVy = Math.abs(body.velocity.y) * s.tezukaZone.getPhantomReboundScale();
        const newVxMag = Math.sqrt(Math.max(25, (speed * speed) - (newVy * newVy)));
        const newVx = body.velocity.x < 0 ? -newVxMag : newVxMag;

        body.setVelocity(newVx, direction * newVy);
    }

    /**
     * Avanza el paseo sobre la red o la curva progresiva de la paleta rosa.
     * Se llama una vez por frame desde Game.update, antes de updateWalls.
     */
    public updatePinkTrajectory (deltaMs: number): void
    {
        const s = this.scene;
        if (s.zeroShiki.isActive()) return;
        const handled = this.pinkTrajectory.update(deltaMs, s.ball);
        if (!handled && !s.isServing && !s.serveInFlight)
        {
            const body = s.ball.body as Phaser.Physics.Arcade.Body;
            if (this.pinkTrajectory.maybeTriggerTightropeMidfield(s.ball, body))
            {
                // Mutuamente excluyente con Iron Pole Strike en el mismo tiro.
                s.setPinkIronPoleStrikeActive(false);
            }
        }
    }

    public checkForGoal (): void
    {
        const s = this.scene;
        if (s.isServing)
        {
            return;
        }

        if (s.ball.x < -BALL_RADIUS)
        {
            s.scorePoint(2);
        }
        else if (s.ball.x > GAME_WIDTH + BALL_RADIUS)
        {
            s.scorePoint(1);
        }
    }

    public handlePaddleHit (paddle: Phaser.Physics.Arcade.Image, direction: 1 | -1): void
    {
        const s = this.scene;
        if (s.isGameOver) return;

        const currentTime = s.time.now;
        const player = direction === 1 ? 1 : 2;

        if (player === 1)
        {
            s.paddleHitFlashP1 = 180;
        }
        else
        {
            s.paddleHitFlashP2 = 180;
        }
        
        const isCornerHit = s.tezukaZone.isCornerHit(paddle, s.ball.x, s.ball.y);
        
        // El manager ahora decide si es Zone o Phantom internamente
        s.tezukaZone.handlePaddleHit(player, isCornerHit, currentTime);

        // Registrar qui�n golpe� por �ltima vez (para World of Ice)
        s.iceAbilities.setLastBallHitter(player);

        // Zero Shiki Drop / Serve (paleta verde esmeralda): se arma incluso en saque.
        const isEmeraldHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'green';
        s.zeroShiki.clear();
        if (isEmeraldHitter)
        {
            s.zeroShiki.arm(player, s.serveInFlight);
        }

        // Pink abilities state
        // Un nuevo golpe de paleta cancela cualquier curva o paseo en curso.
        this.pinkTrajectory.cancel();
        const hitterIsPink = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'pink';
        // Wonder Castle vuelve a estar disponible con cada golpe de la paleta
        // rosa; los rebotes provocados por el rival lo desactivan.
        if (hitterIsPink)
        {
            this.opponentWallBounce = false;
        }
        if (this.isPinkAbilityActive())
        {
            if (hitterIsPink)
            {
                // Cada golpe de la paleta rosa rearma Iron Pole Strike (zona central)
                // y Tightrope Walking (inversión vertical en la mitad si no hay rebote).
                s.setPinkIronPoleStrikeActive(true);
                this.pinkTrajectory.armTightropeWalking(player === 1 ? 1 : -1);
            }
            else
            {
                this.pinkTrajectory.disarmTightropeWalking();
            }
            // Temporal Difference Hell: curva en cada rebote de pared mientras
            // la �ltima en golpear haya sido la paleta rosa.
            s.setPinkTemporalDifferenceHellActive(true);
            // Wonder Castle permanece activo mientras la paleta rosa est� activa;
            // el boost se aplica en InputController seg�n rebotes de pared.
            s.setPinkWonderCastleActive(true);
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const isServeHit = s.serveInFlight;
        const tannhauserWasActive = s.iceAbilities.isTannhauserServeActive();
        const isWhiteHitter = s.randomWhiteManager?.isWhitePlayer(player) ?? false;
        const whiteAbility = s.randomWhiteManager?.getCurrentAbility() ?? 'none';
        const isYellowHitter = s.yellowAbilities.isYellowPlayer(player);
        const hasMoonVolley = isYellowHitter;
        const hasSpinServe = isYellowHitter;

        // Cualquier golpe de paleta cierra el Spin Serve y la Moon Volley
        // anteriores. Si golpea quien puede usarlos, se abrir+�n de nuevo.
        if (s.yellowAbilities.isSpinActive() || s.yellowAbilities.isSpinArmed())
        {
            s.yellow.endSpin();
        }

        if (s.yellowAbilities.isMoonVolleyActive())
        {
            s.yellow.endMoonVolley();
        }

        // Tannh+�user Serve solo puede aplicarse durante la fase de saque
        // (primer golpe con serveInFlight activo), nunca a mitad de un peloteo.
        const isTannhauserServe = isServeHit && (
            player === getNaturalIceOwner(s) && s.iceAbilities.isEnabled()
        );
        const relativeImpact = PhaserMath.Clamp(
            (s.ball.y - paddle.y) / (PADDLE_HEIGHT / 2),
            -1,
            1
        );

        // Moon Volley: cada golpe real de la amarilla, o de la blanca mientras
        // tenga moon_volley activo. Spin Serve: saque de la amarilla o de la blanca
        // mientras tenga spin_serve activo (tambi+�n aplica el arco alto).
        const isYellowServe = isServeHit && (isYellowHitter || hasSpinServe);
        const shouldMoonVolley = hasMoonVolley || isYellowServe;
        const moonVolleyAngle = shouldMoonVolley
            ? s.yellow.getMoonVolleyAngle(relativeImpact)
            : null;

        // El golpe siempre usa la f+�sica normal de la paleta. Tannh+�user se
        // activa despu+�s del golpe inicial y altera +�nicamente el rebote en pared.
                const isOrangeHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'orange';
        let hitSpeed = s.currentBallSpeed;
        let hadoukyuVisualStart = false;
        let hadoukyuVisualEnd = false;
        // Preparar detección de Higuma Otoshi antes de Hadoukyū para no comerse su reducción de velocidad.
        const isBrownHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'brown' && s.brownAbilities.isBrownPlayer(player);
        const brownHigumaCandidate = isBrownHitter && !isServeHit;
        if (this.higumaMaxVelRaised) {
            const normalMax = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(normalMax * 1.2, normalMax * 1.2);
            this.higumaMaxVelRaised = false;
        }

        if (isOrangeHitter) {
            // Hadoukyū: aplica en toda la paleta; más cerca del centro => más potencia.
            const centerFactor = 1 - Math.abs(relativeImpact); // 1 centro, 0 bordes
            this.hadoukyuBoostPct = 1.08 * centerFactor; // maximo 108% en el centro (guino anime)
            this.hadoukyuOwner = player;
            this.hadoukyuShotActive = true;
            hitSpeed = s.currentBallSpeed * (1 + this.hadoukyuBoostPct);
            this.hadoukyuLaunchedSpeed = hitSpeed;
            hadoukyuVisualStart = true;
        } else if (this.hadoukyuShotActive && this.hadoukyuOwner !== null && this.hadoukyuOwner !== player) {
            if (!brownHigumaCandidate) {
                // El oponente devuelve a la mitad de la velocidad total con que fue lanzada.
                hitSpeed = Math.max(BALL_BASE_SPEED * 0.6, this.hadoukyuLaunchedSpeed * 0.5);
                this.hadoukyuBoostPct = 0;
                this.hadoukyuOwner = null;
                this.hadoukyuLaunchedSpeed = 0;
                this.hadoukyuShotActive = false;
                hadoukyuVisualEnd = true;
            }
        } else if (this.hadoukyuShotActive && this.hadoukyuOwner === player) {
            // Mismo dueño golpea de nuevo: no acumula, reinicia.
            this.hadoukyuBoostPct = 0;
            this.hadoukyuOwner = null;
            this.hadoukyuLaunchedSpeed = 0;
            this.hadoukyuShotActive = false;
            hadoukyuVisualEnd = true;
        }

        // El golpe siempre usa la física normal de la paleta. Tannhäuser se
        // activa después del golpe inicial y altera únicamente el rebote en pared.
        // Rai Shot: si el rival devuelve un tiro Rai, se devuelve con la velocidad reducida.
        // (devolución actual mantenida aparte del boost de salida, por ajuste temporal)
        if (this.raiShotBoostPct > 0 && this.raiShotOwner !== null && this.raiShotOwner !== player)
        {
            hitSpeed = hitSpeed / (1 + ABILITIES.BLACK.RAI_SHOT_RETURN_BOOST);
            this.raiShotBoostPct = 0;
            this.raiShotOwner = null;
        }
        else if (this.raiShotBoostPct > 0 && this.raiShotOwner === player)
        {
            // El mismo dueño golpea de nuevo: reinicia estado Rai Shot.
            this.raiShotBoostPct = 0;
            this.raiShotOwner = null;
        }

        // --- Paleta marron ---
        // Disappearing Serve: se arma con el golpe de saque del marrón; la
        // invisibilidad empieza cuando su pelota cruza la línea central.
        if (isBrownHitter && isServeHit) {
            s.brown.armDisappearingServe(player);
        }
        let brownTsubamePlanned = false;
        let brownHakugeiPlanned = false;
        if (brownHigumaCandidate) {
            if (this.hasImprintedBallEffect()) {
                // Sin tope BALL_MAX_SPEED / SUDDEN_DEATH_MAX_SPEED: devuelve el doble real.
                const incomingSpeed = Math.max(
                    1,
                    Math.hypot(body.velocity.x, body.velocity.y),
                    this.hadoukyuShotActive ? this.hadoukyuLaunchedSpeed : 0
                );
                hitSpeed = incomingSpeed * 2;
                const uncappedMax = Math.max(hitSpeed * 1.2, 2500);
                body.setMaxVelocity(uncappedMax, uncappedMax);
                this.higumaMaxVelRaised = true;
                this.cancelImprintedBallEffects();
                hadoukyuVisualEnd = true;
            } else if (!s.brownAbilities.hasAnyActiveEffect()) {
                // Estado marron previo ya consumido: limpiar antes de planificar.
                s.brownAbilities.endTsubame();
                s.brownAbilities.endHakugei();
                const predictedAngle = moonVolleyAngle ?? (relativeImpact * MAX_BOUNCE_ANGLE);
                const predictedVx = Math.cos(predictedAngle) * hitSpeed * direction;
                const predictedVy = Math.sin(predictedAngle) * hitSpeed;
                const predictedX = direction === 1 ? paddle.x + ((PADDLE_WIDTH / 2) + BALL_RADIUS + 1) : paddle.x - ((PADDLE_WIDTH / 2) + BALL_RADIUS + 1);
                const predictedY = s.ball.y;
                // Tsubame si alguna pared se golpea habiendo cruzado el centro,
                // incluso tras rebotes previos; Hakugei solo si no golpeará ninguna pared.
                const willHit = s.brown.willHitWall(predictedX, predictedY, predictedVx, predictedVy);
                const wallAfterCenter = s.brown.willHitWallAfterCenter(predictedX, predictedY, predictedVx, predictedVy, direction);
                if (wallAfterCenter) brownTsubamePlanned = true;
                else if (!willHit) brownHakugeiPlanned = true;
            }
        } else if (!isServeHit) {
            // Cualquier otro golpe cancela efectos marrones pendientes.
            s.brownAbilities.endTsubame();
            s.brownAbilities.endHakugei();
        }

        const maxHitSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        hitSpeed = s.entaku.onPaddleHit(player, isServeHit, hitSpeed, maxHitSpeed);

        // Ka: si el golpeador esta debilitado, sus efectos salen con menor potencia.
        const kaMult = s.blackAbilities.getKaWeakenMultiplier(player, s.time.now);
        hitSpeed = hitSpeed * kaMult;

        const isBlackHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'black'
            && s.blackAbilities.isEnabled();

        // Fu: +30% en el primer golpe del saque SOLO si lo hace la negra.
        // Si la negra sirve, quien golpea primero es el rival y Fu no aplica.
        const isFuServeHit = isServeHit && isBlackHitter;
        if (isFuServeHit)
        {
            hitSpeed = Math.min(maxHitSpeed, hitSpeed * (1 + ABILITIES.BLACK.FU_SERVE_SPEED_BOOST));
        }

        // Rai Shot: tras teletransportarse (paleta negra o blanca), el proximo golpe
        // de esa paleta sale potenciado con efecto de rayo. Si el rival toca antes, se anula.
        const triggeredBlackRaiShot = isBlackHitter && s.blackAbilities.consumeRaiShot(s.time.now);
        const triggeredWhiteRaiShot = isWhiteHitter
            && (s.randomWhiteManager?.consumeRaiShot() ?? false);
        const triggeredRaiShot = triggeredBlackRaiShot || triggeredWhiteRaiShot;

        // Ka (paleta negra): se activa solo si el golpe es desde el centro de la paleta.
        // Al activar, aumenta velocidad, debilita al rival y desvia el tiro 15 grados (alternando).
        const kaCenterHit = Math.abs(relativeImpact) <= ABILITIES.BLACK.KA_CENTER_THRESHOLD;
        let kaActivated = false;
        let kaAngleOffset = 0;
        if (isBlackHitter && !isServeHit && kaCenterHit && !triggeredRaiShot)
        {
            hitSpeed = hitSpeed * (1 + ABILITIES.BLACK.KA_SHOT_SPEED_BOOST);
            const targetPlayer = player === 1 ? 2 : 1;
            s.blackAbilities.beginKaWeaken(targetPlayer, s.time.now);
            kaAngleOffset = PhaserMath.DegToRad(ABILITIES.BLACK.KA_ANGLE_DEG) * s.blackAbilities.consumeKaAngleSign();
            kaActivated = true;
        }
        if (triggeredRaiShot)
        {
            this.raiShotBoostPct = ABILITIES.BLACK.RAI_SHOT_SPEED_BOOST;
            this.raiShotOwner = player;
            hitSpeed = hitSpeed * (1 + this.raiShotBoostPct);
            const boosted = 1 + this.raiShotBoostPct;
            body.setVelocity(body.velocity.x * boosted, body.velocity.y * boosted);
            if (triggeredBlackRaiShot)
            {
                s.blackAbilities.beginRaiShot(player);
            }
            else
            {
                s.randomWhiteManager?.beginRaiShot(player);
            }
            s.rai.playRaiShotEffect(s.ball.x, s.ball.y);
            s.emitOnlineFx({ type: 'rai_shot', x: s.ball.x, y: s.ball.y });
        }
        else
        {
            if (!isBlackHitter && s.blackAbilities.isRaiShotArmed(s.time.now))
            {
                s.blackAbilities.cancelRaiShot();
            }
            if (!isWhiteHitter && (s.randomWhiteManager?.isRaiShotArmed() ?? false))
            {
                s.randomWhiteManager.cancelRaiShot();
            }
            if (s.blackAbilities.isRaiShotActive())
            {
                s.blackAbilities.endRaiShot();
                s.rai.clearEffects();
            }
            if (s.randomWhiteManager?.isRaiShotActive())
            {
                s.randomWhiteManager.endRaiShot();
                s.rai.clearEffects();
            }
        }

        // Dark Green: Teni Muhō No Kiwami (+30% tiro) + Clone Technique.
        const isDarkGreenHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'dark_green'
            && s.darkGreenAbilities.isDarkGreenPlayer(player);
        if (isDarkGreenHitter)
        {
            hitSpeed = Math.min(s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED, hitSpeed * (1 + ABILITIES.DARK_GREEN.SHOT_SPEED_BOOST));
            s.darkGreen.onOriginalPaddleHit();
        }
        else if (s.darkGreenAbilities.isEnabled())
        {
            const dgOwner = s.darkGreenAbilities.getDarkGreenPlayer();
            if (dgOwner !== null && dgOwner !== player)
            {
                s.darkGreen.spawnCloneOnOpponentHit();
            }
        }

        // Blue: Semigod (+30% tiro) + Yips (parpadeo al golpear).
        const isBlueHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'blue'
            && s.blueAbilities.isBluePlayer(player);
        if (isBlueHitter)
        {
            hitSpeed = Math.min(s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED, hitSpeed * (1 + ABILITIES.BLUE.SHOT_SPEED_BOOST));
            s.blue.onBluePaddleHit();
        }

        // Gray: Eighth Consciousness (+20% velocidad de tiro, heredado también por las bolas fantasma).
        const isGrayHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'gray'
            && s.grayAbilities.isGrayPlayer(player);
        if (isGrayHitter)
        {
            hitSpeed = Math.min(
                s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED,
                hitSpeed * (1 + ABILITIES.GRAY.SHOT_SPEED_BOOST)
            );
        }

        const baseAngle = moonVolleyAngle ?? (relativeImpact * MAX_BOUNCE_ANGLE);
        const hadoukyuAngleOffset = isOrangeHitter
            ? (Math.random() < 0.5 ? -1 : 1) * ABILITIES.ORANGE.HADOUKYU_ANGLE_BOOST
            : 0;
        const angle = baseAngle + hadoukyuAngleOffset + kaAngleOffset;
        body.setVelocity(
            Math.cos(angle) * hitSpeed * direction,
            Math.sin(angle) * hitSpeed
        );
        if (brownTsubamePlanned) {
            s.brownAbilities.beginTsubame(player);
        }
        if (brownHakugeiPlanned) {
            s.brown.startHakugei(player, body);
        }

        if (moonVolleyAngle !== null)
        {
            s.yellow.beginMoonVolley(angle);
        }

        if (isYellowServe)
        {
            s.yellow.beginSpinServe(angle);
        }

        if (tannhauserWasActive)
        {
            s.iceAbilities.endServe();
            s.tannhauserServe.endServe();
        }

        if (isTannhauserServe)
        {
            s.iceAbilities.beginServe();
            // Efecto visual de Tannh�user desactivado; se conserva solo la mec�nica.
        }

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        s.ball.setX(direction === 1 ? paddle.x + edgeOffset : paddle.x - edgeOffset);

        // Fu: la bola "corta el viento" cuando la negra golpea el saque.
        if (isFuServeHit)
        {
            s.fuWind.playSlash(s.ball.x, s.ball.y, body.velocity.x, body.velocity.y);
            s.emitOnlineFx({ type: 'fu_wind', x: s.ball.x, y: s.ball.y, vx: body.velocity.x, vy: body.velocity.y });
        }

        // Hadoukyū: celeste y aura sobrehumana; se apaga al devolver la bola.
        if (hadoukyuVisualEnd)
        {
            s.hadoukyuAura.end(s.ball);
            s.emitOnlineFx({ type: 'hadoukyu_end' });
        }
        if (hadoukyuVisualStart)
        {
            s.hadoukyuAura.begin(s.ball, body.velocity.x, body.velocity.y);
            s.emitOnlineFx({ type: 'hadoukyu_start', vx: body.velocity.x, vy: body.velocity.y });
        }

        // Ka (fuego): se activa solo en golpe centrado (no saque / no Rai Shot).
        if (kaActivated && !triggeredRaiShot)
        {
            s.blackAbilities.beginKaShot();
            s.kaFire.playIgnite(s.ball.x, s.ball.y, body.velocity.x, body.velocity.y);
            s.emitOnlineFx({ type: 'ka_ignite', x: s.ball.x, y: s.ball.y, vx: body.velocity.x, vy: body.velocity.y });
        }
        else
        {
            s.blackAbilities.endKaShot();
            s.kaFire.clearEffects();
        }

        // --- Habilidad paleta gris: Eighth Consciousness ---
        // Si la bola real toca una paleta, las bolas fantasma activas desaparecen.
        s.gray.clearEffects();
        s.emitOnlineFx({ type: 'eighth_clear' });
        // Cada golpe del jugador gris invoca bolas fantasma hasta el tope.
        if (isGrayHitter) {
            const preVx = body.velocity.x;
            const preVy = body.velocity.y;
            const seed = (Math.random() * 0xffffffff) >>> 0;
            s.gray.spawnDuplicates(body, seed);
            s.emitOnlineFx({ type: 'eighth_spawn', x: s.ball.x, y: s.ball.y, vx: preVx, vy: preVy, seed });
        }

        // El primer golpe termina la fase de velocidad reducida; el efecto
        // Tannh+�user permanece hasta que la pelota vuelve a tocar una paleta.
                // El primer golpe termina la fase de velocidad reducida; el efecto
        // Tannhäuser permanece hasta que la pelota vuelve a tocar una paleta.
        s.serveInFlight = false;
        // El saque invisible termina en cuanto la bola vuelve a tocar una paleta.
        if (s.brownAbilities.isDisappearingServeActive()) {
            s.brown.endDisappearingServeVisual();
        }
        this.registerBounce();
        playSfx(s, 'paddle_hit');
        s.emitOnlineFx({ type: 'sfx', key: 'paddle_hit' });

        // --- Habilidades paleta roja ---
        const isRedHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'red' && s.redAbilities.isEnabled();
        if (isRedHitter) {
            // Knuckle Serve: solo en saque.
            if (isServeHit) {
                s.redAbilities.beginKnuckleServe(player);
                s.spinServe.begin(s.ball.x, s.ball.y, 0xff3333);
            } else {
                s.redAbilities.endKnuckleServe();
                s.spinServe.end();
            }
            // Red shot en vuelo (para Bloodshot/Phantom Ball).
            s.redAbilities.beginRedShot(player);
        } else {
            // Bloodshot: aplica en golpe directo; Knuckle Serve también cuenta si impacta tras el rebote.
            const redShotDirect = s.redAbilities.isRedShotInFlight() && !s.redAbilities.didRedShotHitWall();
            const knuckleServeImpact = s.redAbilities.isRedShotInFlight() && s.redAbilities.didRedShotHitWall() && s.redAbilities.isKnuckleServeShot();
            if (redShotDirect || knuckleServeImpact) {
                const redOwner = s.redAbilities.getRedShotOwner() ?? s.redAbilities.getRedPlayer();
                if (redOwner !== null && player !== redOwner) {
                    const converted = s.redAbilities.registerDirectHit(player, s.time.now);
                    s.red.updateBloodshotVisual();
                    if (converted) {
                        // Sangrado activado: feedback leve.
                        s.cameras.main.shake(90, 0.003);
                    }
                }
            }
            // Golpe del rival: termina el tiro rojo anterior.
            s.redAbilities.endRedShot();
            s.redAbilities.endKnuckleServe();
            s.spinServe.end();
        }

        // --- Habilidades paleta morada (Habu / Shukuchiho / Big Bang) ---
        const isPurpleHitter = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'purple' && s.purpleAbilities.isEnabled();
        if (isPurpleHitter) {
            // Big Bang: similar al Knuckle Serve, solo en saque.
            if (isServeHit) {
                s.purpleAbilities.beginBigBang(player);
                const b = s.ball.body as Phaser.Physics.Arcade.Body;
                s.purple.playBigBangBurst(s.ball.x, s.ball.y, b.velocity.x, b.velocity.y, 'launch');
                s.cameras.main.shake(75, 0.0028);
            } else {
                s.purpleAbilities.endBigBang();
            }

            // El Habu no se activa en saques, solo en golpes durante el peloteo.
            const habuAllowed = !isServeHit && Math.abs(relativeImpact) < 0.8;
            s.purpleAbilities.beginShot(player, habuAllowed);
            if (habuAllowed) {
                const b = s.ball.body as Phaser.Physics.Arcade.Body;
                s.purpleAbilities.setHabuBase(b.velocity.x, b.velocity.y);
            }
        } else {
            // Big Bang: al devolverse la pelota, reduce velocidad un 20%.
            if (s.purpleAbilities.isBigBangActive()) {
                const owner = s.purpleAbilities.getBigBangOwner();
                if (owner !== null && owner !== player) {
                    const body = s.ball.body as Phaser.Physics.Arcade.Body;
                    const speed = Math.max(BALL_BASE_SPEED * 0.6, Math.hypot(body.velocity.x, body.velocity.y) * (1 - ABILITIES.PURPLE.BIG_BANG_RETURN_SLOW));
                    const angle = Math.atan2(body.velocity.y, body.velocity.x);
                    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
                    s.currentBallSpeed = speed;
                    s.purple.playBigBangBurst(s.ball.x, s.ball.y, body.velocity.x, body.velocity.y, 'impact');
                    s.cameras.main.shake(95, 0.0035);
                }
                s.purpleAbilities.endBigBang();
            }
            // Shukuchiho: se habilita cada que la pelota es devuelta por el adversario.
            if (s.purpleAbilities.isEnabled()) {
                s.purpleAbilities.enableShukuchiho();
            }
            s.purpleAbilities.endShot();
        }
// La paleta amarilla ya no usa conteo de golpes para Synchro (temporal).

        if (isWhiteHitter)
        {
            this.abilities.onWhitePaddleHit(player, paddle, whiteAbility);
        }

        // Si el golpeador fue el rival de la paleta blanca en 2 vs 2, la paleta blanca cambia aleatoriamente su habilidad para la recepci+�n
        if (!isWhiteHitter)
        {
            this.abilities.onRivalPaddleHit();
        }

        // World of Ice: cada golpe del rival pasada la mitad rellena solo los
        // cristales que faltan; no recrea los existentes ni relaja distancias.
        // Importante: evaluar DESPUES de onRivalPaddleHit para no generar
        // cristales si World of Ice blanca acaba de terminar / shatter.
        const cyanIcePlayer = getCyanIcePlayer(s);
        const whiteHiddenIcePlayer = getWhiteHiddenIcePlayer(s);
        const iceOwner = cyanIcePlayer ?? whiteHiddenIcePlayer ?? s.icePlayer;
        const crystalCount = whiteHiddenIcePlayer !== null && cyanIcePlayer === null
            ? ABILITIES.ICE.CRYSTAL_COUNT_WHITE
            : ABILITIES.ICE.CRYSTAL_COUNT;
        s.iceAbilities.ensureCrystalsOnRivalHit(
            player,
            iceOwner,
            s.ball.x,
            s.ball.y,
            s.leftPaddle.x,
            s.leftPaddle.y,
            s.rightPaddle.x,
            s.rightPaddle.y,
            crystalCount
        );

        // 3. Efectos visuales del rebote
        const sparkColor = direction === 1 ? COLORS.player1 : COLORS.player2;
        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, sparkColor, 10);
        s.emitOnlineFx({ type: 'sparks', x: s.ball.x, y: s.ball.y, color: sparkColor, count: 10 });

        const shakeIntensity = Math.abs(relativeImpact) > 0.7 ? 70 : 45;
        s.cameras.main.shake(shakeIntensity, 0.0015);

        // 4. Le avisamos a Tezuka Zone que este jugador acaba de devolver la pelota
        // (Esto quita el color azul/rojo de la paleta del rival y resetea las paredes)
        s.tezukaZone.onOpponentHit(player);
    }

    /**
     * Rebote de la bola contra el clon de Synchro.
     * El clon devuelve la bola hacia el lado rival, pero no intercepta saques.
     */
    /** Cancela Habu si es interceptado por una paleta clon (Clone Technique o Synchro). */
    private cancelHabuOnCloneHit (): { wasActive: boolean; baseSpeed: number }
    {
        const s = this.scene;
        const wasActive = s.purpleAbilities.isHabuActive();
        const baseSpeed = wasActive ? s.purpleAbilities.getHabuBase().speed : 0;
        if (wasActive || s.purpleAbilities.isHabuArmed())
        {
            s.purpleAbilities.endHabu();
            s.purpleAbilities.endShot();
            s.purple.clearEffects();
        }
        if (s.purpleAbilities.isEnabled())
        {
            s.purpleAbilities.enableShukuchiho();
        }
        return { wasActive, baseSpeed };
    }

    public handleDarkGreenCloneHit (cloneX: number, cloneY: number, impactY?: number): void
    {
        const s = this.scene;
        if (s.isGameOver || s.serveInFlight) return;

        const owner = s.darkGreenAbilities.getDarkGreenPlayer();
        if (!owner) return;

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const { wasActive: habuWasActive, baseSpeed: habuBaseSpeed } = this.cancelHabuOnCloneHit();

        const direction: 1 | -1 = owner === 1 ? 1 : -1;
        const hitY = impactY ?? s.ball.y;
        const rel = Math.max(-1, Math.min(1, (hitY - cloneY) / (PADDLE_HEIGHT / 2)));
        const angle = rel * MAX_BOUNCE_ANGLE * 0.9;
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const currentSpeed = habuWasActive && habuBaseSpeed > 0
            ? habuBaseSpeed
            : Math.hypot(body.velocity.x, body.velocity.y);
        const speed = Math.min(maxSpeed, Math.max(s.currentBallSpeed, currentSpeed));

        body.setVelocity(Math.cos(angle) * speed * direction, Math.sin(angle) * speed);

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        s.ball.setPosition(cloneX + (direction === 1 ? edgeOffset : -edgeOffset), hitY);

        s.iceAbilities.setLastBallHitter(owner);
        this.registerBounce();
        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, 0x1f7a4a, 10);
        s.emitOnlineFx({ type: 'sparks', x: s.ball.x, y: s.ball.y, color: 0x1f7a4a, count: 10 });
        playSfx(s, 'paddle_hit');
        s.emitOnlineFx({ type: 'sfx', key: 'paddle_hit' });
    }

    public handleSynchroHit (impactY?: number): void
    {
        const s = this.scene;
        if (s.isGameOver || s.serveInFlight)
        {
            return;
        }

        const owner = s.yellowAbilities.getYellowPlayer();
        const clone = s.synchroClone.getImage();

        if (!owner || !s.synchroClone.isActive())
        {
            return;
        }

        // El clon nunca hereda ni activa la Moon Volley de la paleta real.
        s.yellow.endMoonVolley();

        const { wasActive: habuWasActive, baseSpeed: habuBaseSpeed } = this.cancelHabuOnCloneHit();

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const direction: 1 | -1 = owner === 1 ? 1 : -1;
        const hitY = impactY ?? s.ball.y;
        const relativeImpact = PhaserMath.Clamp(
            (hitY - clone.y) / (PADDLE_HEIGHT / 2),
            -1,
            1
        );
        const angle = relativeImpact * MAX_BOUNCE_ANGLE * 0.85;
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const currentSpeed = habuWasActive && habuBaseSpeed > 0
            ? habuBaseSpeed
            : Math.hypot(body.velocity.x, body.velocity.y);
        const speed = Math.min(maxSpeed, Math.max(s.currentBallSpeed, currentSpeed));

        body.setVelocity(
            Math.cos(angle) * speed * direction,
            Math.sin(angle) * speed
        );

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        s.ball.setPosition(clone.x + (direction === 1 ? edgeOffset : -edgeOffset), hitY);

        // El clon act+�a como una devoluci+�n de la paleta due+�a.
        s.iceAbilities.setLastBallHitter(owner);
        this.registerBounce();

        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, 0xffe600, 10);
        s.emitOnlineFx({ type: 'sparks', x: s.ball.x, y: s.ball.y, color: 0xffe600, count: 10 });
        s.cameras.main.shake(45, 0.0015);
        playSfx(s, 'paddle_hit');
        s.emitOnlineFx({ type: 'sfx', key: 'paddle_hit' });
    }


    public registerBounce (): void
    {
        const s = this.scene;
        // Durante el saque la velocidad se mantiene fija en la mitad del m+�ximo
        // hasta que se produce el primer golpe de paleta.
        if (s.serveInFlight)
        {
            return;
        }

        s.bounceCount += 1;

        const nextLevel = Math.floor(s.bounceCount / BOUNCES_PER_SPEED_LEVEL);

        if (nextLevel <= s.speedLevel)
        {
            return;
        }

        s.speedLevel = nextLevel;

        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const nextSpeed = Math.min(
            BALL_BASE_SPEED + (s.speedLevel * BALL_SPEED_STEP),
            maxSpeed
        );

        if (nextSpeed === s.currentBallSpeed)
        {
            return;
        }

        s.currentBallSpeed = nextSpeed;
        this.applyCurrentBallSpeed();
    }

    public applyCurrentBallSpeed (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);

        if (currentSpeed === 0)
        {
            return;
        }

        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const targetSpeed = Math.min(s.currentBallSpeed, maxSpeed);
        const factor = targetSpeed / currentSpeed;
        body.setVelocity(body.velocity.x * factor, body.velocity.y * factor);
    }

    public serveBall (direction: 1 | -1): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;

        // La pelota conserva la salida normal desde el centro a velocidad reducida.
        // Tannh+�user se activa cuando P1 golpea por primera vez la pelota.

        const angle = PhaserMath.FloatBetween(-0.42, 0.42);

        // El saque sale a la mitad de la velocidad m+�xima activa para dar tiempo
        // de reacci+�n. Al primer golpe de paleta se recupera la velocidad normal.
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        let serveSpeed = maxSpeed / 2;

        // Fu no altera la velocidad del saque: aumenta el primer golpe de pelota
        // (handlePaddleHit, isServeHit) cuando el saque es de la paleta negra.

        this.resetPaddles();
        s.ball.setPosition(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        s.ballTrail?.reset(GAME_WIDTH / 2, GAME_HEIGHT / 2);
        s.ball.setVisible(true);
        body.setVelocity(
            Math.cos(angle) * serveSpeed * direction,
            Math.sin(angle) * serveSpeed
        );

        s.serveInFlight = true;
        s.isServing = false;
        this.pinkTrajectory.cancel();
        this.opponentWallBounce = false;
        this.hadoukyuBoostPct = 0;
        this.hadoukyuOwner = null;
        this.hadoukyuLaunchedSpeed = 0;
        this.hadoukyuShotActive = false;
        s.hadoukyuAura.end(s.ball);
        s.zeroShiki.clear();
        if (this.higumaMaxVelRaised) {
            const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
            this.higumaMaxVelRaised = false;
        }
        this.raiShotBoostPct = 0;
        this.raiShotOwner = null;
        if (this.higumaMaxVelRaised) {
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
            this.higumaMaxVelRaised = false;
        }
        this.phantomAnimating = false;
        s.ball.setVisible(true);
        s.redAbilities.endRedShot();
        s.redAbilities.endKnuckleServe();
        s.entakuAbilities.endShot();
        s.entaku.clearEffects();
        s.blackAbilities.endKaShot();
        s.kaFire.clearEffects();
        s.spinServe?.end();

        // El Disappearing Serve no se dispara al lanzar la bola: se arma en el
        // primer golpe del jugador marrón y se activa al cruzar el centro.
        s.brown.endDisappearingServeVisual();
    }

    /** Tannh�user: boost de velocidad al golpear pared, sin efecto visual. */
    /** Knuckle Serve (roja): al chocar pared, +20% velocidad y ángulo hacia la paleta rival actual. */
    private applyKnuckleServeWallBounce (body: Phaser.Physics.Arcade.Body): void {
        const s = this.scene;
        if (!s.redAbilities.isKnuckleActive()) return;
        const owner = s.redAbilities.getKnuckleOwner();
        if (!owner) { s.redAbilities.endKnuckleServe(); return; }
        const targetPaddle = owner === 1 ? s.rightPaddle : s.leftPaddle;
        const dx = targetPaddle.x - s.ball.x;
        const dy = targetPaddle.y - s.ball.y;
        const angle = Math.atan2(dy, dx);
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const boosted = Math.min(speed * (1 + ABILITIES.RED.KNUCKLE_WALL_SPEED_BOOST), maxSpeed);
        body.setVelocity(Math.cos(angle) * boosted, Math.sin(angle) * boosted);
        s.currentBallSpeed = boosted;
        s.redAbilities.endKnuckleServe();
        s.spinServe.end();
    }

    /** Big Bang (morada): al rebotar en pared durante el saque, gana velocidad. */
    private applyBigBangWallBounce (body: Phaser.Physics.Arcade.Body): void {
        const s = this.scene;
        if (!s.purpleAbilities.isBigBangActive()) return;
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const boosted = Math.min(speed * (1 + ABILITIES.PURPLE.BIG_BANG_WALL_SPEED_BOOST), maxSpeed);
        const angle = Math.atan2(body.velocity.y, body.velocity.x);
        body.setVelocity(Math.cos(angle) * boosted, Math.sin(angle) * boosted);
        s.currentBallSpeed = boosted;
        s.purple.playBigBangBurst(s.ball.x, s.ball.y, body.velocity.x, body.velocity.y, 'wall');
        s.cameras.main.shake(120, 0.0045);
        s.cameras.main.flash(90, 168, 85, 247);
    }

    /** Hadoukyū: al rebotar en pared reduce velocidad 20% y apaga el efecto visual. */
    private handleHadoukyuWallBounce (body: Phaser.Physics.Arcade.Body): void {
        if (!this.hadoukyuShotActive) return;
        const factor = 1 - ABILITIES.ORANGE.HADOUKYU_WALL_SPEED_REDUCTION;
        body.setVelocity(body.velocity.x * factor, body.velocity.y * factor);
        this.hadoukyuBoostPct = 0;
        this.hadoukyuOwner = null;
        this.hadoukyuLaunchedSpeed = 0;
        this.hadoukyuShotActive = false;
        this.scene.hadoukyuAura.end(this.scene.ball);
        this.scene.emitOnlineFx({ type: 'hadoukyu_end' });
    }

    /** Bloodshot/Phantom Ball: rebote de pared del vuelo rojo. */
    private handleRedWallBounce (): void {
        const s = this.scene;
        if (!s.redAbilities.isRedShotInFlight()) return;
        // Marca que hubo pared: el golpe ya no cuenta como directo.
        s.redAbilities.markRedShotWallBounce();
        // Cada rebote en pared de un tiro rojo reduce los stacks de Sangrado en 1
        // (independientemente de si se activó Phantom Ball).
        s.redAbilities.resetBloodStacksByBounce();
        s.red.updateBloodshotVisual();
    }

    /**
     * Phantom Ball (roja): al pegar en pared pasando la mitad del campo,
     * se desintegra y reaparece al lado opuesto (arriba<->abajo).
     * Solo 1 vez hasta que el rival devuelva la pelota.
     */
    private applyRedPhantomBall (body: Phaser.Physics.Arcade.Body, wallDirection: 1 | -1): boolean {
        const s = this.scene;
        if (this.phantomAnimating) return true;
        if (!s.redAbilities.isEnabled() || !s.redAbilities.isRedShotInFlight()) return false;
        if (!s.redAbilities.canUsePhantom()) return false;
        const owner = s.redAbilities.getRedShotOwner();
        if (owner === null || !s.redAbilities.isRedPlayer(owner)) return false;

        // No se activa durante el saque/Knuckle Serve.
        if (s.serveInFlight || s.redAbilities.isKnuckleServeShot() || s.redAbilities.isKnuckleActive()) return false;

        // Solo si ya pasó la mitad del campo.
        const pastMidfield = owner === 1 ? s.ball.x > GAME_WIDTH / 2 : s.ball.x < GAME_WIDTH / 2;
        if (!pastMidfield) return false;

        s.redAbilities.markPhantomUsed();

        const fromX = s.ball.x;
        const fromY = wallDirection === 1 ? (BALL_RADIUS + 2) : (GAME_HEIGHT - BALL_RADIUS - 2);
        const toY = wallDirection === 1 ? (GAME_HEIGHT - BALL_RADIUS - 2) : (BALL_RADIUS + 2);
        const vx = body.velocity.x;
        const vy = body.velocity.y;

        this.phantomAnimating = true;
        body.setVelocity(0, 0);
        s.ball.setPosition(fromX, fromY);
        s.ball.setVisible(false);
        s.red.playPhantomEffect(fromX, fromY, 0xff6666);
        s.emitOnlineFx({ type: 'phantom', x: fromX, y: fromY, color: 0xff6666 });

        s.time.delayedCall(800, () => {
            if (!s.ball || !s.ball.body || !s.ball.active) return;
            if (s.isGameOver || s.isServing || s.isCountdown) {
                this.phantomAnimating = false;
                s.ball.setVisible(true);
                return;
            }
            s.ball.setPosition(fromX, toY);
            s.ball.setVisible(true);
            s.red.playPhantomEffect(fromX, toY, 0xffaaaa);
            s.emitOnlineFx({ type: 'phantom', x: fromX, y: toY, color: 0xffaaaa });
            const b = s.ball.body as Phaser.Physics.Arcade.Body;
            b.setVelocity(vx, vy);
            this.phantomAnimating = false;
        });

        return true;
    }

    private applyTannhauserWallBoost (): void
    {
        const s = this.scene;
        if (!s.iceAbilities.isTannhauserServeActive())
        {
            return;
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const speed = Math.hypot(body.velocity.x, body.velocity.y);
        if (speed <= 0)
        {
            return;
        }

        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const boosted = Math.min(speed * 1.15, maxSpeed);
        const scale = boosted / speed;
        body.setVelocity(body.velocity.x * scale, body.velocity.y * scale);
        s.currentBallSpeed = boosted;
    }

    /** Multiplicador de velocidad de paleta por Hadoukyū; la rival baja al devolver. */
    public getHadoukyuPaddleSpeedMultiplier(player: 1 | 2): number
    {
        if (!this.hadoukyuShotActive) return 1;
        if (this.hadoukyuOwner === null || this.hadoukyuOwner === player) return 1;
        return 1 - ABILITIES.ORANGE.HADOUKYU_RIVAL_PADDLE_SLOWDOWN;
    }

    public stopBall (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        body.setVelocity(0, 0);
        this.pinkTrajectory.cancel();
        this.opponentWallBounce = false;
        this.hadoukyuBoostPct = 0;
        this.hadoukyuOwner = null;
        this.hadoukyuLaunchedSpeed = 0;
        this.hadoukyuShotActive = false;
        s.hadoukyuAura.end(s.ball);
        s.zeroShiki.clear();
        if (this.higumaMaxVelRaised) {
            const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
            body.setMaxVelocity(maxSpeed * 1.2, maxSpeed * 1.2);
            this.higumaMaxVelRaised = false;
        }
    }

    /** Efectos impresos en la bola (para Higuma Otoshi de la paleta marron). */
    public hasImprintedBallEffect(): boolean {
        const s = this.scene;
        if (s.purpleAbilities.isHabuActive() || s.purpleAbilities.isHabuArmed() || s.purpleAbilities.isBigBangActive()) return true;
        if (s.entakuAbilities.isEntakuActive() || s.entakuAbilities.isEntakuArmed()) return true;
        if (s.yellowAbilities.isMoonVolleyActive() || s.yellowAbilities.isSpinActive() || s.yellowAbilities.isSpinArmed()) return true;
        if (s.redAbilities.isKnuckleActive()) return true;
        if (s.iceAbilities.isTannhauserServeActive()) return true;
        if (s.brownAbilities.isTsubameActive() || s.brownAbilities.isHakugeiActive()) return true;
        if (this.hadoukyuShotActive) return true;
        if (s.blackAbilities.isKaShotActive()) return true;
        if (s.blackAbilities.isRaiShotActive() || (s.randomWhiteManager?.isRaiShotActive() ?? false)) return true;
        return false;
    }

    /** Cancela efectos impresos de la bola (Higuma Otoshi). */
    public cancelImprintedBallEffects(): void {
        const s = this.scene;
        s.purpleAbilities.endHabu();
        s.purpleAbilities.endBigBang();
        s.purpleAbilities.endShot();
        s.entakuAbilities.endShot();
        s.entaku.clearEffects();
        s.yellow.endMoonVolley();
        s.yellow.endSpin();
        s.yellowAbilities.endSpin();
        s.yellowAbilities.endMoonVolley();
        s.redAbilities.endRedShot();
        s.redAbilities.endKnuckleServe();
        s.iceAbilities.endServe();
        s.brownAbilities.endTsubame();
        s.brownAbilities.endHakugei();
        this.hadoukyuBoostPct = 0;
        this.hadoukyuOwner = null;
        this.hadoukyuLaunchedSpeed = 0;
        this.hadoukyuShotActive = false;
        s.hadoukyuAura.end(s.ball);
        s.blackAbilities.endKaShot();
        s.kaFire.clearEffects();
        s.blackAbilities.endRaiShot();
        s.randomWhiteManager?.endRaiShot();
        this.raiShotBoostPct = 0;
        this.raiShotOwner = null;
        s.rai.clearEffects();
        this.pinkTrajectory.endCurve();
        this.pinkTrajectory.cancel();
    }
}
