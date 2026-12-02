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

/** Física de paletas, paredes, saque y progresión de velocidad de la bola. */
export class BallPhysics
{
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

        if (s.ball.y - BALL_RADIUS <= 0 && velocityY < 0)
        {
            s.ball.setY(BALL_RADIUS);
            this.resolveWallBounce(body, 1);
            this.registerBounce();
            s.tezukaZone.registerWallHit();
            s.yellow.endMoonVolley();
            s.yellowAbilities.activateArmedSpin();
        }

        if (s.ball.y + BALL_RADIUS >= GAME_HEIGHT && velocityY > 0)
        {
            s.ball.setY(GAME_HEIGHT - BALL_RADIUS);
            this.resolveWallBounce(body, -1);
            this.registerBounce();
            s.tezukaZone.registerWallHit();
            s.yellow.endMoonVolley();
            s.yellowAbilities.activateArmedSpin();
        }
    }

    /**
     * Refleja la pelota contra una pared.
     * Si la Tezuka Phantom está activa (o se activa con este mismo rebote),
     * el componente vertical del rebote se reduce al 30% y el horizontal se
     * compensa para conservar la velocidad total. Así la pelota no sale
     * disparada en diagonal, sino que se desliza casi plana junto a la pared.
     *
     * @param direction -1 para la pared inferior (sale hacia arriba), 1 para la superior.
     */
    public resolveWallBounce (
        body: Phaser.Physics.Arcade.Body,
        direction: 1 | -1
    ): void
    {
        const s = this.scene;
        if (!s.tezukaZone.shouldApplyPhantomBounce())
        {
            body.setVelocityY(direction * Math.abs(body.velocity.y));
            return;
        }

        const speed = Math.hypot(body.velocity.x, body.velocity.y);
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

        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        const isServeHit = s.serveInFlight;
        const tannhauserWasActive = s.iceAbilities.isTannhauserServeActive();
        const isWhiteHitter = s.randomWhiteManager?.isWhitePlayer(player) ?? false;
        const whiteAbility = s.randomWhiteManager?.getCurrentAbility() ?? 'none';
        const isYellowHitter = s.yellowAbilities.isYellowPlayer(player);
        const hasMoonVolley = isYellowHitter || (isWhiteHitter && whiteAbility === 'moon_volley');
        const hasSpinServe = isYellowHitter || (isWhiteHitter && whiteAbility === 'spin_serve');

        // Cualquier golpe de paleta cierra el Spin Serve y la Moon Volley
        // anteriores. Si golpea quien puede usarlos, se abrirán de nuevo.
        if (s.yellowAbilities.isSpinActive() || s.yellowAbilities.isSpinArmed())
        {
            s.yellow.endSpin();
        }

        if (s.yellowAbilities.isMoonVolleyActive())
        {
            s.yellow.endMoonVolley();
        }

        // Tannhäuser Serve solo puede aplicarse durante la fase de saque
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
        // mientras tenga spin_serve activo (también aplica el arco alto).
        const isYellowServe = isServeHit && (isYellowHitter || hasSpinServe);
        const shouldMoonVolley = hasMoonVolley || isYellowServe;
        const moonVolleyAngle = shouldMoonVolley
            ? s.yellow.getMoonVolleyAngle(relativeImpact)
            : null;

        // El golpe siempre usa la física normal de la paleta. Tannhäuser se
        // activa después del golpe inicial y altera únicamente el rebote en pared.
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
        // Tannhäuser permanece hasta que la pelota vuelve a tocar una paleta.
        s.serveInFlight = false;
        this.registerBounce();
        playSfx(s, 'paddle_hit');

        // La paleta amarilla ya no usa conteo de golpes para Synchro (temporal).

        if (isWhiteHitter)
        {
            this.abilities.onWhitePaddleHit(player, paddle, whiteAbility);
        }

        // Si el golpeador fue el rival de la paleta blanca en 2 vs 2, la paleta blanca cambia aleatoriamente su habilidad para la recepción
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

        // El clon actúa como una devolución de la paleta dueña.
        s.iceAbilities.setLastBallHitter(owner);
        this.registerBounce();

        emitSparks(s.sparkEmitter, s.ball.x, s.ball.y, 0xffe600, 10);
        s.cameras.main.shake(45, 0.0015);
        playSfx(s, 'paddle_hit');
    }


    public registerBounce (): void
    {
        const s = this.scene;
        // Durante el saque la velocidad se mantiene fija en la mitad del máximo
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
        // Tannhäuser se activa cuando P1 golpea por primera vez la pelota.

        const angle = PhaserMath.FloatBetween(-0.42, 0.42);

        // El saque sale a la mitad de la velocidad máxima activa para dar tiempo
        // de reacción. Al primer golpe de paleta se recupera la velocidad normal.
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
    }

    public stopBall (): void
    {
        const s = this.scene;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;
        body.setVelocity(0, 0);
    }
}
