import { Math as PhaserMath } from 'phaser';
import type { GameScene } from './scene-api';
import type { AbilityController } from './ability-controller';
import { getNaturalIceOwner } from './ice-ownership';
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

/** F├¡sica de paletas, paredes, saque y progresi├│n de velocidad de la bola. */
export class BallPhysics
{
    private tightropeInFlight = false;
    private wallBounceSinceLastPaddleHit = false;
    private tightropeSavedVx = 0;
    private tightropeSavedVy = 0;
    private tightropeTravelDirY: 1 | -1 = 1;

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

    // Zonas de Tightrope Walking: 2 zonas medianas en el centro horizontal,
    // una en la pared superior y otra en la inferior. Ajustar estos valores
    // para mover/agrandar las zonas rojas de detección.
    public static readonly TIGHTROPE_ZONE_HALF_WIDTH = 45; // tamaño mediano reducido a la mitad (ancho total 90px)
    public static readonly TIGHTROPE_ZONE_CENTER_X = GAME_WIDTH / 2;

    public updateWalls (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        let velocityY = body.velocity.y;

        // Tightrope Walking: al pasar la línea central, recuperar dirección inicial.
        if (this.tightropeInFlight)
        {
            const crossed = (this.tightropeTravelDirY === 1 && s.ball.y >= GAME_HEIGHT / 2)
                || (this.tightropeTravelDirY === -1 && s.ball.y <= GAME_HEIGHT / 2);
            if (crossed)
            {
                body.setVelocity(this.tightropeSavedVx, this.tightropeSavedVy);
                this.tightropeInFlight = false;
                velocityY = body.velocity.y;
            }
        }

        // Tannhäuser elimina el rebote vertical: al tocar una pared, la pelota
        // queda dentro del campo y continúa horizontalmente hacia la otra paleta.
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
        const temporalActive = isPinkActive && s.getPinkTemporalDifferenceHellActive();
        const lastHitter = s.iceAbilities.getLastBallHitter();
        const lastHitterIsPink = lastHitter !== null
            && (lastHitter === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'pink';
        const tightropeArmed = isPinkActive && lastHitterIsPink && s.getPinkTightropeWalkingActive();

        if (s.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
        {
            s.ball.setY(BALL_RADIUS);
            const inZone = this.isInTightropeZone(s.ball.x);
            const tightropeTrigger = tightropeArmed && inZone;
            this.resolveWallBounce(body, 1, temporalActive, tightropeTrigger, 1);
            if (tightropeTrigger)
            {
                // Se activa una vez: desarmar para que no haga bucle en la pared opuesta.
                s.setPinkTightropeWalkingActive(false);
            }
            this.wallBounceSinceLastPaddleHit = true;
            this.registerBounce();
            s.tezukaZone.registerWallHit();
            s.yellow.endMoonVolley();
            s.yellowAbilities.activateArmedSpin();
        }

        if (s.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
        {
            s.ball.setY(GAME_HEIGHT - BALL_RADIUS);
            const inZone = this.isInTightropeZone(s.ball.x);
            const tightropeTrigger = tightropeArmed && inZone;
            this.resolveWallBounce(body, -1, temporalActive, tightropeTrigger, -1);
            if (tightropeTrigger)
            {
                s.setPinkTightropeWalkingActive(false);
            }
            this.wallBounceSinceLastPaddleHit = true;
            this.registerBounce();
            s.tezukaZone.registerWallHit();
            s.yellow.endMoonVolley();
            s.yellowAbilities.activateArmedSpin();
        }
    }

    private isPinkAbilityActive (): boolean
    {
        const s = this.scene;
        return s.paddleSkinP1 === 'pink' || s.paddleSkinP2 === 'pink';
    }

    /** Zona roja en el centro horizontal de la pared (arriba o abajo). */
    private isInTightropeZone (ballX: number): boolean
    {
        return Math.abs(ballX - BallPhysics.TIGHTROPE_ZONE_CENTER_X) <= BallPhysics.TIGHTROPE_ZONE_HALF_WIDTH;
    }

    public getWallBounceSinceLastPaddleHit (): boolean
    {
        return this.wallBounceSinceLastPaddleHit;
    }

    /**
     * Refleja la pelota contra una pared.
     * - Tightrope Walking: si se activa en zona roja, apunta al punto rojo opuesto.
     * - Temporal Difference Hell: aplica +/-15° en rebotes de pared (si no hay Tightrope activo).
     * - Tezuka Phantom: conserva su comportamiento existente.
     */
    public resolveWallBounce (
        body: Phaser.Physics.Arcade.Body,
        direction: 1 | -1,
        temporalDiffHellActive = false,
        tightropeTrigger = false,
        wallDirection: 1 | -1 = direction
    ): void
    {
        const s = this.scene;
        const speed = Math.max(1, Math.hypot(body.velocity.x, body.velocity.y));

        // Tightrope Walking: desde zona roja de una pared hacia la zona roja opuesta.
        // Guarda la dirección previa para restaurarla al pasar la línea central.
        if (tightropeTrigger)
        {
            this.tightropeSavedVx = body.velocity.x;
            this.tightropeSavedVy = body.velocity.y;
            this.tightropeTravelDirY = wallDirection;

            const targetX = BallPhysics.TIGHTROPE_ZONE_CENTER_X;
            const targetY = wallDirection === 1 ? (GAME_HEIGHT - BALL_RADIUS) : BALL_RADIUS;
            const dx = targetX - s.ball.x;
            const dy = targetY - s.ball.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            body.setVelocity((dx / dist) * speed, (dy / dist) * speed);
            this.tightropeInFlight = true;
            return;
        }

        // Si venimos de un Tightrope en vuelo y llegamos a la pared opuesta,
        // restauramos la dirección original previa al Tightrope.
        if (this.tightropeInFlight)
        {
            body.setVelocity(this.tightropeSavedVx, this.tightropeSavedVy);
            this.tightropeInFlight = false;
            return;
        }

        // Temporal Difference Hell: +/-15° fijo en rebote de pared.
        if (temporalDiffHellActive && !s.tezukaZone.shouldApplyPhantomBounce())
        {
            const baseAngle = Math.atan2(direction * Math.abs(body.velocity.y), body.velocity.x);
            const delta = PhaserMath.DEG_TO_RAD * 15 * (Math.random() < 0.5 ? -1 : 1);
            const nextAngle = baseAngle + delta;
            body.setVelocity(Math.cos(nextAngle) * speed, Math.sin(nextAngle) * speed);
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

        // Registrar quién golpeó por última vez (para World of Ice)
        s.iceAbilities.setLastBallHitter(player);

        // Pink abilities state
        this.wallBounceSinceLastPaddleHit = false;
        this.tightropeInFlight = false;
        const hitterIsPink = (player === 1 ? s.paddleSkinP1 : s.paddleSkinP2) === 'pink';
        if (this.isPinkAbilityActive())
        {
            // Temporal Difference Hell: se cancela solo cuando el oponente toca la pelota
            if (hitterIsPink)
            {
                s.setPinkTemporalDifferenceHellActive(true);
                s.setPinkTightropeWalkingActive(true);
            }
            else
            {
                s.setPinkTemporalDifferenceHellActive(false);
            }
            // Wonder Castle permanece activo mientras la paleta rosa esté activa;
            // el boost se aplica en InputController según rebotes de pared.
            s.setPinkWonderCastleActive(true);
        }

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const isServeHit = s.serveInFlight;
        const tannhauserWasActive = s.iceAbilities.isTannhauserServeActive();
        const isWhiteHitter = s.randomWhiteManager?.isWhitePlayer(player) ?? false;
        const whiteAbility = s.randomWhiteManager?.getCurrentAbility() ?? 'none';
        const isYellowHitter = s.yellowAbilities.isYellowPlayer(player);
        const hasMoonVolley = isYellowHitter || (isWhiteHitter && whiteAbility === 'moon_volley');
        const hasSpinServe = isYellowHitter || (isWhiteHitter && whiteAbility === 'spin_serve');

        // Cualquier golpe de paleta cierra el Spin Serve y la Moon Volley
        // anteriores. Si golpea quien puede usarlos, se abrir├ín de nuevo.
        if (s.yellowAbilities.isSpinActive() || s.yellowAbilities.isSpinArmed())
        {
            s.yellow.endSpin();
        }

        if (s.yellowAbilities.isMoonVolleyActive())
        {
            s.yellow.endMoonVolley();
        }

        // Tannh├ñuser Serve solo puede aplicarse durante la fase de saque
        // (primer golpe con serveInFlight activo), nunca a mitad de un peloteo.
        const isTannhauserServe = isServeHit && (
            (player === getNaturalIceOwner(s) && s.iceAbilities.isEnabled()) ||
            (isWhiteHitter && whiteAbility === 'tannhauser_serve')
        );
        const relativeImpact = PhaserMath.Clamp(
            (s.ball.y - paddle.y) / (PADDLE_HEIGHT / 2),
            -1,
            1
        );

        // Moon Volley: cada golpe real de la amarilla, o de la blanca mientras
        // tenga moon_volley activo. Spin Serve: saque de la amarilla o de la blanca
        // mientras tenga spin_serve activo (tambi├®n aplica el arco alto).
        const isYellowServe = isServeHit && (isYellowHitter || hasSpinServe);
        const shouldMoonVolley = hasMoonVolley || isYellowServe;
        const moonVolleyAngle = shouldMoonVolley
            ? s.yellow.getMoonVolleyAngle(relativeImpact)
            : null;

        // El golpe siempre usa la f├¡sica normal de la paleta. Tannh├ñuser se
        // activa despu├®s del golpe inicial y altera ├║nicamente el rebote en pared.
        const angle = moonVolleyAngle ?? (relativeImpact * MAX_BOUNCE_ANGLE);
        body.setVelocity(
            Math.cos(angle) * s.currentBallSpeed * direction,
            Math.sin(angle) * s.currentBallSpeed
        );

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
            s.tannhauserServe.beginServe(s.ball.x, s.ball.y, angle);
        }

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        s.ball.setX(direction === 1 ? paddle.x + edgeOffset : paddle.x - edgeOffset);

        // El primer golpe termina la fase de velocidad reducida; el efecto
        // Tannh├ñuser permanece hasta que la pelota vuelve a tocar una paleta.
        s.serveInFlight = false;
        this.registerBounce();
        playSfx(s, 'paddle_hit');

        // La paleta amarilla ya no usa conteo de golpes para Synchro (temporal).

        if (isWhiteHitter)
        {
            this.abilities.onWhitePaddleHit(player, paddle, whiteAbility);
        }

        // Si el golpeador fue el rival de la paleta blanca en 2 vs 2, la paleta blanca cambia aleatoriamente su habilidad para la recepci├│n
        if (!isWhiteHitter)
        {
            this.abilities.onRivalPaddleHit();
        }

        // 3. Efectos visuales del rebote
        const sparkColor = direction === 1 ? COLORS.player1 : COLORS.player2;
        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, sparkColor, 10);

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
    public handleSynchroHit (): void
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

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const direction: 1 | -1 = owner === 1 ? 1 : -1;
        const relativeImpact = PhaserMath.Clamp(
            (s.ball.y - clone.y) / (PADDLE_HEIGHT / 2),
            -1,
            1
        );
        const angle = relativeImpact * MAX_BOUNCE_ANGLE * 0.85;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
        const speed = Math.max(s.currentBallSpeed, currentSpeed);

        body.setVelocity(
            Math.cos(angle) * speed * direction,
            Math.sin(angle) * speed
        );

        const edgeOffset = (PADDLE_WIDTH / 2) + BALL_RADIUS + 1;
        s.ball.setX(clone.x + (direction === 1 ? edgeOffset : -edgeOffset));

        // El clon act├║a como una devoluci├│n de la paleta due├▒a.
        s.iceAbilities.setLastBallHitter(owner);
        this.registerBounce();

        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, 0xffe600, 10);
        s.cameras.main.shake(45, 0.0015);
        playSfx(s, 'paddle_hit');
    }


    public registerBounce (): void
    {
        const s = this.scene;
        // Durante el saque la velocidad se mantiene fija en la mitad del m├íximo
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
        // Tannh├ñuser se activa cuando P1 golpea por primera vez la pelota.

        const angle = PhaserMath.FloatBetween(-0.42, 0.42);

        // El saque sale a la mitad de la velocidad m├íxima activa para dar tiempo
        // de reacci├│n. Al primer golpe de paleta se recupera la velocidad normal.
        const maxSpeed = s.isSuddenDeath ? SUDDEN_DEATH_MAX_SPEED : BALL_MAX_SPEED;
        const serveSpeed = maxSpeed / 2;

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
        this.tightropeInFlight = false;
        this.wallBounceSinceLastPaddleHit = false;
    }

    public stopBall (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        body.setVelocity(0, 0);
        this.tightropeInFlight = false;
        this.wallBounceSinceLastPaddleHit = false;
    }
}
