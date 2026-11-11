import {
    BALL_RADIUS,
    PADDLE_HEIGHT,
    PADDLE_WIDTH
} from '../config/gameplay';

export interface TezukaState {
    enabled: boolean;
    zoneActive: boolean;
    phantomActive: boolean;
    lastHitTime: number;
}

export interface TezukaConfig {
    /** Franja en las esquinas de la paleta donde un golpe no activa la zona (0.15 = 15%) */
    cornerThreshold: number;
    /** Radio de alcance/succión en píxeles frente a la paleta */
    influenceWidth: number;
    /** Fuerza base de curvatura al entrar en el radio */
    baseSteerRate: number;
    /** Fuerza máxima adicional de curvatura cerca del centro de la paleta */
    maxAdditionalSteerRate: number;
    /** Límite de curvatura vertical máxima respecto a la velocidad total (0.65 = 65%) */
    maxCurveRatio: number;
    /** Curvatura vertical del efecto Phantom cuando toca la pared */
    phantomCurvature: number;
}

export class TezukaZoneManager {
    private p1State: TezukaState;
    private p2State: TezukaState;
    private config: TezukaConfig;
    private lastHitter: 1 | 2 | null = null; // Quién golpeó por última vez

    constructor() {
        // =========================================================================
        // PARCHE DE BALANCE — AJUSTES DE LA TEZUKA ZONE (NERF AL 50%)
        // Modifica estos valores para calibrar la dificultad y poder de la habilidad:
        // =========================================================================
        this.config = {
            cornerThreshold: 0.15,          // 15% superior/inferior no activa Zone
            influenceWidth: 200,            // ANTES: 280 px  -> AHORA: 200 px (alcance reducido)
            baseSteerRate: 3.0,             // ANTES: 5.0     -> AHORA: 3.0 (viraje de entrada moderado)
            maxAdditionalSteerRate: 15.0,   // ANTES: 24.0    -> AHORA: 15.0 (succión central al 50%)
            maxCurveRatio: 0.70,            // ANTES: 0.85    -> AHORA: 0.70 (tope de ángulo de curvatura)
            phantomCurvature: 0.5           // Curvatura Phantom normal
        };
        this.resetStates();
    }

    public resetStates(): void {
        this.p1State = { enabled: false, zoneActive: false, phantomActive: false, lastHitTime: 0 };
        this.p2State = { enabled: false, zoneActive: false, phantomActive: false, lastHitTime: 0 };
        this.lastHitter = null;
    }

    public resetRound(): void {
        this.p1State.zoneActive = false;
        this.p1State.phantomActive = false;
        this.p2State.zoneActive = false;
        this.p2State.phantomActive = false;
        this.lastHitter = null;
    }

    public toggleAbility(player: 1 | 2): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = !state.enabled;

        if (!state.enabled) {
            state.zoneActive = false;
            state.phantomActive = false;
        }
    }

    public isEnabled(player: 1 | 2): boolean {
        return player === 1 ? this.p1State.enabled : this.p2State.enabled;
    }

    public registerWallHit(side: 1 | 2): void {
        // Si el último que golpeó fue el P1, y la bola toca el lado del P1...
        // La Phantom se activa pero ya NO se cancela la Tezuka Zone
        if (this.lastHitter === 1 && side === 1 && this.p1State.zoneActive) {
            this.p1State.phantomActive = true;
        }
        // Si el último que golpeó fue el P2, y la bola toca el lado del P2...
        else if (this.lastHitter === 2 && side === 2 && this.p2State.zoneActive) {
            this.p2State.phantomActive = true;
        }
    }

    public handlePaddleHit(
        player: 1 | 2,
        isCornerHit: boolean,
        currentTime: number
    ): void {
        const state = player === 1 ? this.p1State : this.p2State;
        const oppState = player === 1 ? this.p2State : this.p1State;

        // ¡EL ARREGLO ESTÁ AQUÍ!
        // Cuando alguien golpea, solo apagamos la Phantom del rival.
        // NO apagamos la Zone del rival, porque ahora es cuando debe empezar a atraer la pelota.
        oppState.phantomActive = false;

        // Evaluamos el golpe del jugador actual
        if (state.enabled) {
            // Primero reseteamos los efectos anteriores de este jugador
            state.zoneActive = false;
            state.phantomActive = false;

            if (isCornerHit) {
                // Golpe en esquina: se pierde el efecto de este golpe
            }
            else {
                // Por defecto, asumimos que es un golpe limpio (Zone)
                // Si toca su pared antes de cruzar, registerWallHit lo cambiará a Phantom
                state.zoneActive = true;
                this.lastHitter = player;
            }

            state.lastHitTime = currentTime;
        }
    }

    public onOpponentHit(_returningPlayer: 1 | 2): void {
        // Ya no necesitamos hacer nada aquí, la lógica se maneja en handlePaddleHit
    }

    public isTezukaZoneActive(player: 1 | 2): boolean {
        return player === 1 ? this.p1State.zoneActive : this.p2State.zoneActive;
    }

    public isTezukaPhantomActive(player: 1 | 2): boolean {
        return player === 1 ? this.p1State.phantomActive : this.p2State.phantomActive;
    }

    public updatePaddleVisual(
        paddle: Phaser.Physics.Arcade.Image,
        _player: 1 | 2
    ): void {
        // La paleta conserva su color blanco retro original en todo momento (sin cambio de color)
        paddle.clearTint();
    }

    public isCornerHit(
        paddle: Phaser.Physics.Arcade.Image,
        ballX: number,
        ballY: number
    ): boolean {
        const paddleTop = paddle.y - (PADDLE_HEIGHT / 2);
        const paddleBottom = paddle.y + (PADDLE_HEIGHT / 2);
        const paddleLeft = paddle.x - (PADDLE_WIDTH / 2);
        const paddleRight = paddle.x + (PADDLE_WIDTH / 2);
        const cornerHeight = PADDLE_HEIGHT * this.config.cornerThreshold;

        const topLeft = ballX >= paddleLeft && ballX <= paddleLeft + BALL_RADIUS && ballY >= paddleTop && ballY <= paddleTop + cornerHeight;
        const topRight = ballX >= paddleRight - BALL_RADIUS && ballX <= paddleRight && ballY >= paddleTop && ballY <= paddleTop + cornerHeight;
        const bottomLeft = ballX >= paddleLeft && ballX <= paddleLeft + BALL_RADIUS && ballY >= paddleBottom - cornerHeight && ballY <= paddleBottom;
        const bottomRight = ballX >= paddleRight - BALL_RADIUS && ballX <= paddleRight && ballY >= paddleBottom - cornerHeight && ballY <= paddleBottom;

        return topLeft || topRight || bottomLeft || bottomRight;
    }

    public getInfluenceWidth(): number {
        return this.config.influenceWidth;
    }

    /**
     * Curva la dirección de la pelota hacia el centro de la paleta al entrar al radio de la Tezuka Zone.
     * Al entrar al radio comienza de inmediato a dirigirse al centro, y gana mayor efecto
     * y fuerza de succión cuanto más cerca está del centro de la paleta.
     * La rapidez escalar total se conserva estrictamente (sin aceleración artificial).
     * Devuelve la proximidad normalizada [0, 1].
     */
    public applyZoneEffect(
        ball: Phaser.Physics.Arcade.Image,
        paddle: Phaser.Physics.Arcade.Image,
        delta: number,
        player: 1 | 2 = 1
    ): number {
        const body = ball.body as Phaser.Physics.Arcade.Body;
        if (!body) {
            return 0;
        }

        const isMovingTowardsPaddle = player === 1 ? body.velocity.x < 0 : body.velocity.x > 0;
        if (!isMovingTowardsPaddle) {
            return 0;
        }

        const faceX = player === 1
            ? paddle.x + (PADDLE_WIDTH / 2)
            : paddle.x - (PADDLE_WIDTH / 2);

        const distance = player === 1 ? ball.x - faceX : faceX - ball.x;
        if (distance <= 0 || distance > this.config.influenceWidth) {
            return 0;
        }

        // Proximidad: 0 al entrar al radio, 1 en la cara de la paleta
        const proximity = Math.max(0, Math.min(1, 1 - (distance / this.config.influenceWidth)));
        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
        if (currentSpeed <= 0 || dt <= 0) {
            return proximity;
        }

        // El centro vertical de la paleta es el punto dulce de la Tezuka Zone
        const targetY = paddle.y;
        const diffY = targetY - ball.y;

        // Estimación del tiempo restante hasta que la bola alcance la cara de la paleta
        const speedX = Math.max(25, Math.abs(body.velocity.x));
        const timeToReach = Math.max(0.04, distance / speedX);

        // Velocidad vertical ideal para coincidir exactamente con el centro de la paleta
        const idealVy = diffY / timeToReach;

        // Parche de balance: fuerza de viraje calibrada mediante la configuración (nerf 50%)
        const steerRate = this.config.baseSteerRate + (this.config.maxAdditionalSteerRate * Math.pow(proximity, 1.3));
        const steerStep = Math.min(1.0, steerRate * dt);

        let newVy = body.velocity.y + (idealVy - body.velocity.y) * steerStep;

        // Limitar vy con maxCurveRatio para que la bola no doble ángulos imposibles si viene muy lejos
        const maxVy = currentSpeed * this.config.maxCurveRatio;
        newVy = Math.max(-maxVy, Math.min(maxVy, newVy));

        // Conservar exactamente la rapidez escalar (energía cinética)
        const newVxMag = Math.sqrt(Math.max(25, (currentSpeed * currentSpeed) - (newVy * newVy)));
        const newVx = player === 1 ? -newVxMag : newVxMag;

        body.setVelocity(newVx, newVy);

        return proximity;
    }

    public applyPhantomEffect(ball: Phaser.Physics.Arcade.Image, currentSpeed: number): void {
        const body = ball.body as Phaser.Physics.Arcade.Body;
        const direction = ball.y < 300 ? -1 : 1;
        body.velocity.y += direction * 15;

        const speed = Math.hypot(body.velocity.x, body.velocity.y);
        if (speed > currentSpeed) {
            body.velocity.x *= (currentSpeed / speed);
            body.velocity.y *= (currentSpeed / speed);
        }
    }
}