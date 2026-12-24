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
    /** Permite desactivar la transición Zone -> Phantom por rebote de pared (ej. blanca). */
    phantomBounceEnabled: boolean;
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
    /** Escala del rebote Phantom (0.30 = 70% menos de ángulo, trayectoria plana) */
    phantomReboundScale: number;
}

export class TezukaZoneManager {
    private p1State: TezukaState;
    private p2State: TezukaState;
    private config: TezukaConfig;
    private lastHitter: 1 | 2 | null = null; // Quién golpeó por última vez
    /** Habilidad Tezuka que está recibiendo la bola (puede coexistir con el último golpeador). */
    private incomingPlayer: 1 | 2 | null = null;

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
            phantomReboundScale: 0.30       // Rebote Phantom reducido al 70%: trayectoria plana (como la referencia)
        };
        this.resetStates();
    }

    public resetStates(): void {
        this.p1State = { enabled: false, zoneActive: false, phantomActive: false, lastHitTime: 0, phantomBounceEnabled: true };
        this.p2State = { enabled: false, zoneActive: false, phantomActive: false, lastHitTime: 0, phantomBounceEnabled: true };
        this.lastHitter = null;
        this.incomingPlayer = null;
    }

    public resetRound(): void {
        this.p1State.zoneActive = false;
        this.p1State.phantomActive = false;
        this.p2State.zoneActive = false;
        this.p2State.phantomActive = false;
        this.lastHitter = null;
        this.incomingPlayer = null;
    }

    public toggleAbility(player: 1 | 2): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = !state.enabled;

        if (!state.enabled) {
            state.zoneActive = false;
            state.phantomActive = false;
        }
    }

    public setEnabled(player: 1 | 2, enabled: boolean): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = enabled;

        if (!enabled) {
            state.zoneActive = false;
            state.phantomActive = false;
            if (this.incomingPlayer === player) {
                this.incomingPlayer = null;
            }
            if (this.lastHitter === player) {
                this.lastHitter = null;
            }
        }
    }

    public isEnabled(player: 1 | 2): boolean {
        return player === 1 ? this.p1State.enabled : this.p2State.enabled;
    }

    /**
     * Activa directamente la Tezuka Zone para el jugador indicado.
     */
    public setZoneActive(player: 1 | 2, active: boolean, markAsHitter: boolean = true): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = true;
        state.zoneActive = active;
        if (active) {
            state.phantomActive = false;
            if (markAsHitter) {
                this.lastHitter = player;
                this.incomingPlayer = null;
            } else {
                this.incomingPlayer = player;
            }
        } else if (this.incomingPlayer === player) {
            this.incomingPlayer = null;
        }
    }

    /**
     * Activa directamente la Tezuka Phantom para el jugador indicado.
     */
    public setPhantomActive(player: 1 | 2, active: boolean, markAsHitter: boolean = true): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = true;
        state.phantomActive = active;
        if (active) {
            state.zoneActive = false;
            if (markAsHitter) {
                this.lastHitter = player;
                this.incomingPlayer = null;
            } else {
                this.incomingPlayer = player;
            }
        } else if (this.incomingPlayer === player) {
            this.incomingPlayer = null;
        }
    }

        public setPhantomBounceEnabled(player: 1 | 2, enabled: boolean): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.phantomBounceEnabled = enabled;
    }

    private canTogglePhantomOrZone(player: 1 | 2): boolean {
        const state = player === 1 ? this.p1State : this.p2State;
        if (!state.phantomBounceEnabled) return false;
        if (!state.zoneActive && !state.phantomActive) return false;
        return this.lastHitter === player || this.incomingPlayer === player;
    }

    public registerWallHit(): void {
        // Alternan en cada rebote de pared elegible: no pueden estar activas a la vez.
        if (this.canTogglePhantomOrZone(1)) {
            const toPhantom = this.p1State.zoneActive;
            this.p1State.zoneActive = !toPhantom;
            this.p1State.phantomActive = toPhantom;
        }
        if (this.canTogglePhantomOrZone(2)) {
            const toPhantom = this.p2State.zoneActive;
            this.p2State.zoneActive = !toPhantom;
            this.p2State.phantomActive = toPhantom;
        }
    }

public handlePaddleHit(
        player: 1 | 2,
        isCornerHit: boolean,
        currentTime: number
    ): void {
        const state = player === 1 ? this.p1State : this.p2State;
        const oppState = player === 1 ? this.p2State : this.p1State;

        // Al devolver la pelota, la Phantom del rival se desactiva de inmediato.
        oppState.phantomActive = false;

        // El golpe anterior deja de ser válido: ningún rebote posterior puede
        // reactivar la Phantom del jugador que ya no tiene la pelota.
        this.lastHitter = null;
        this.incomingPlayer = null;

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
                // Si la pelota toca cualquier pared durante el vuelo,
                // registerWallHit activará la Phantom de este jugador.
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

    /**
     * Indica si un rebote de pared debe aplicar la reducción de la Phantom.
     * Se aplica si la Phantom ya está activa o si este mismo rebote la va a activar
     * (último golpeador con la Tezuka Zone activa, sin importar el lado de la pared).
     */
    public shouldApplyPhantomBounce(): boolean {
        if (this.p1State.phantomActive || this.p2State.phantomActive) {
            return true;
        }

        if (this.canTogglePhantomOrZone(1) || this.canTogglePhantomOrZone(2)) {
            return true;
        }

        return false;
    }

    /** Escala aplicada al componente vertical del rebote Phantom (0.30 = 70% menos). */
    public getPhantomReboundScale(): number {
        return this.config.phantomReboundScale;
    }

    /**
     * Cancela las habilidades activas del jugador indicado (Zone, Phantom, enabled).
     * Se usa al congelar al rival con World of Ice. Si el jugador era el lastHitter,
     * se invalida para que ningún rebote posterior reactive su Phantom.
     */
    public cancelAbilities(player: 1 | 2): void {
        const state = player === 1 ? this.p1State : this.p2State;
        state.enabled = false;
        state.zoneActive = false;
        state.phantomActive = false;

        if (this.lastHitter === player) {
            this.lastHitter = null;
        }
        if (this.incomingPlayer === player) {
            this.incomingPlayer = null;
        }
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
        player: 1 | 2 = 1,
        strongPull: boolean = false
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
        if (distance <= 0) {
            return 0;
        }

        // Contra efectos especiales (misma lista que Higuma Otoshi), la atracción empieza
        // desde la mitad del campo (nunca desde el lado rival).
        const halfCourtRange = 400;
        const inOwnHalf = player === 1 ? ball.x <= halfCourtRange : ball.x >= halfCourtRange;
        if (strongPull && !inOwnHalf) {
            return 0;
        }

        const maxRange = strongPull ? halfCourtRange : this.config.influenceWidth;
        if (distance > maxRange) {
            return 0;
        }

        // Proximidad: 0 al entrar en el rango (mitad del campo o radio normal), 1 en la paleta.
        const proximity = Math.max(0, Math.min(1, 1 - (distance / maxRange)));
        const dt = Math.min(Math.max(delta, 0), 50) / 1000;
        const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
        if (currentSpeed <= 0 || dt <= 0) {
            return proximity;
        }

        // El centro vertical de la paleta es el punto dulce de la Tezuka Zone
        const targetY = paddle.y;
        const diffY = targetY - ball.y;

        // Estimación del tiempo restante hasta que la bola alcance la cara de la paleta
        const speedX = Math.max(40, Math.abs(body.velocity.x));
        const timeToReach = Math.max(0.04, distance / speedX);

        // Velocidad vertical ideal para coincidir con el centro de la paleta sin frenar la bola.
        const idealVy = diffY / timeToReach;

        // Curva natural y progresiva: a mayor velocidad de la pelota, mayor fuerza de atracción.
        let steerRate = this.config.baseSteerRate + (this.config.maxAdditionalSteerRate * Math.pow(proximity, 1.15));
        if (strongPull) {
            const speedScale = Math.pow(Math.max(1, currentSpeed / 400), 1.2);
            steerRate = steerRate * (0.85 + 1.45 * speedScale) * (0.35 + 0.65 * proximity);
        }
        const steerStep = Math.min(0.85, steerRate * dt);

        let newVy = body.velocity.y + (idealVy - body.velocity.y) * steerStep;

        // Permitir mayor ángulo de corrección cuando hay efecto especial, manteniendo fluidez.
        const maxCurveRatio = strongPull ? 0.82 : this.config.maxCurveRatio;
        const maxVy = currentSpeed * maxCurveRatio;
        newVy = Math.max(-maxVy, Math.min(maxVy, newVy));

        // Conservar estrictamente la rapidez escalar total (sin ralentizar jamás la pelota).
        const newVxMag = Math.sqrt(Math.max(25, (currentSpeed * currentSpeed) - (newVy * newVy)));
        const newVx = player === 1 ? -newVxMag : newVxMag;

        body.setVelocity(newVx, newVy);

        return proximity;
    }
}