import type { GameScene } from './scene-api';
import { ABILITIES } from '../../config/abilities';
import { GAME_HEIGHT, BALL_RADIUS } from '../../config/gameplay';

/** Controlador visual/actualización de Habu (paleta morada). */
export class PurpleController {
    constructor(private readonly scene: GameScene) {}

    /**
     * Habu: se arma al golpear y se activa al pasar la mitad del campo.
     * Oscila como resorte alrededor de la trayectoria base, con +20% velocidad.
     */
    public updateHabu(delta: number): void {
        const s = this.scene;
        if (s.isGameOver || s.isServing || s.isCountdown) return;
        const body = s.ball.body as Phaser.Physics.Arcade.Body;

        if (s.purpleAbilities.isHabuArmed()) {
            const owner = s.purpleAbilities.getShotOwner();
            const crossed = owner === 1 ? s.ball.x >= 400 : s.ball.x <= 400;
            if (crossed) {
                const base = s.purpleAbilities.getHabuBase();
                if (base.speed > 0) {
                    const boosted = base.speed * (1 + ABILITIES.PURPLE.HABU_SPEED_BOOST);
                    const scale = boosted / base.speed;
                    s.purpleAbilities.setHabuBase(base.vx * scale, base.vy * scale);
                }
                s.purpleAbilities.activateHabu();
            } else {
                return;
            }
        }

        if (!s.purpleAbilities.isHabuActive()) return;
        const base = s.purpleAbilities.getHabuBase();
        if (base.speed <= 0) return;

        const phase = s.purpleAbilities.addHabuPhase(delta);
        const wave = Math.sin(phase);
        const amp = ABILITIES.PURPLE.HABU_AMPLITUDE;
        const nx = -base.vy / base.speed;
        const ny = base.vx / base.speed;
        let vx = base.vx + nx * wave * amp;
        let vy = base.vy + ny * wave * amp;
        const mag = Math.max(1, Math.hypot(vx, vy));
        vx = (vx / mag) * base.speed;
        vy = (vy / mag) * base.speed;
        body.setVelocity(vx, vy);

        const r = BALL_RADIUS;
        if (s.ball.y < r) s.ball.y = r;
        if (s.ball.y > GAME_HEIGHT - r) s.ball.y = GAME_HEIGHT - r;
    }
}
