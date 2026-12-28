import { PhaserMath } from '../utils/phaser-lite';
import { ABILITIES } from '../config/abilities';
import {
    GAME_HEIGHT,
    PADDLE_HEIGHT,
    PADDLE_WIDTH
} from '../config/gameplay';
import { PaddleKiAura } from './paddle-aura';

/**
 * Clon físico de Synchro. Usa el mismo cuerpo blanco y el mismo aura amarilla
 * que la paleta real, de modo que ambos se vean idénticos en tamaño y forma.
 */
export class SynchroCloneEffect
{
    private readonly image: Phaser.Physics.Arcade.Image;
    private readonly aura: PaddleKiAura;
    private active = false;

    constructor (private readonly scene: Phaser.Scene)
    {
        // Mismo cuerpo que la paleta real (blanco, sin padding extra).
        this.image = scene.physics.add.image(0, 0, 'neon-paddle-p1');
        this.image.setDepth(4);
        this.image.setVisible(false);

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setImmovable(true);
        body.setSize(PADDLE_WIDTH, PADDLE_HEIGHT, true);
        body.setCollideWorldBounds(true);
        body.enable = false;

        // Aura idéntica a la de la paleta amarilla real (glow + chispas).
        this.aura = new PaddleKiAura(scene, 'yellow');
    }

    public getImage (): Phaser.Physics.Arcade.Image
    {
        return this.image;
    }

    public isActive (): boolean
    {
        return this.active;
    }

    public spawn (owner: 1 | 2, _ownerPaddle: Phaser.Physics.Arcade.Image): void
    {
        const x = owner === 1
            ? ABILITIES.YELLOW.SYNCHRO_X_P1
            : ABILITIES.YELLOW.SYNCHRO_X_P2;

        // Al inicio de la partida el clon aparece en el punto medio.
        const y = GAME_HEIGHT / 2;

        this.scene.tweens.killTweensOf(this.image);

        this.image.setPosition(x, y);
        this.image.setVisible(true);
        this.image.setAlpha(0);

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.enable = true;
        body.setVelocity(0, 0);

        this.active = true;

        // El aura aparece con el clon, sin esperar al primer frame de juego.
        this.aura.clear();
        this.aura.update(this.image, true, false, 16);

        this.scene.tweens.add({
            targets: this.image,
            alpha: 1,
            duration: 180,
            ease: 'Quad.Out'
        });
    }

    /** Refresca la duración del clon si Synchro vuelve a activarse. */
    public refresh (ownerPaddle: Phaser.Physics.Arcade.Image): void
    {
        if (!this.active)
        {
            return;
        }

        this.image.y = PhaserMath.Clamp(
            ownerPaddle.y,
            PADDLE_HEIGHT / 2,
            GAME_HEIGHT - PADDLE_HEIGHT / 2
        );
        this.image.setAlpha(1);
        this.aura.update(this.image, true, false, 16);
    }

    /** Devuelve el clon a su posición inicial (centro vertical) en cada saque. */
    public resetToCenter (owner: 1 | 2): void
    {
        if (!this.active)
        {
            return;
        }

        const x = owner === 1
            ? ABILITIES.YELLOW.SYNCHRO_X_P1
            : ABILITIES.YELLOW.SYNCHRO_X_P2;

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.setVelocity(0, 0);
        this.image.setPosition(x, GAME_HEIGHT / 2);
        this.aura.update(this.image, true, false, 16);
    }

    /** El clon sigue el movimiento inverso de la paleta dueña. */
    public follow (ownerPaddle: Phaser.Physics.Arcade.Image, delta: number = 16): void
    {
        if (!this.active)
        {
            return;
        }

        const ownerBody = ownerPaddle.body as Phaser.Physics.Arcade.Body;
        const cloneBody = this.image.body as Phaser.Physics.Arcade.Body;

        cloneBody.setVelocityY(
            -ownerBody.velocity.y * ABILITIES.YELLOW.SYNCHRO_SPEED_FACTOR
        );

        this.aura.update(this.image, true, false, delta);
    }

    public expire (): void
    {
        if (!this.active)
        {
            return;
        }

        this.active = false;

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.enable = false;
        body.setVelocity(0, 0);

        this.scene.tweens.killTweensOf(this.image);
        this.aura.fadeOut(220);
        this.scene.tweens.add({
            targets: this.image,
            alpha: 0,
            duration: 220,
            ease: 'Quad.In',
            onComplete: () => this.image.setVisible(false)
        });
    }

    public clear (): void
    {
        this.active = false;

        if (!this.image?.body)
        {
            return;
        }

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.enable = false;
        body.setVelocity(0, 0);

        this.scene.tweens?.killTweensOf(this.image);
        this.aura.clear();
        this.image.setAlpha(1);
        this.image.setVisible(false);
    }

    public destroy (): void
    {
        this.active = false;
        this.scene.tweens.killTweensOf(this.image);
        this.aura.destroy();
        this.image.destroy();
    }
}
