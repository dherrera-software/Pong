import { Math as PhaserMath } from 'phaser';
import { ABILITIES } from '../config/abilities';
import {
    GAME_HEIGHT,
    PADDLE_HEIGHT,
    PADDLE_WIDTH
} from '../config/gameplay';

const TEXTURE_KEY = 'synchro-clone-yellow-v2';
const TEXTURE_PAD = 8;

function ensureCloneTexture (scene: Phaser.Scene): void
{
    if (scene.textures.exists(TEXTURE_KEY))
    {
        return;
    }

    const width = PADDLE_WIDTH + TEXTURE_PAD * 2;
    const height = PADDLE_HEIGHT + TEXTURE_PAD * 2;
    const x = TEXTURE_PAD;
    const y = TEXTURE_PAD;
    const g = scene.make.graphics({}, false);

    // Glow exterior, inspirado en el aura amarilla de la paleta.
    g.fillStyle(0xcc9900, 0.20);
    g.fillRoundedRect(x - 7, y - 8, PADDLE_WIDTH + 14, PADDLE_HEIGHT + 16, 6);
    g.fillStyle(0xffd000, 0.28);
    g.fillRoundedRect(x - 4, y - 5, PADDLE_WIDTH + 8, PADDLE_HEIGHT + 10, 4);

    // Cuerpo principal: misma silueta rectangular que la paleta real.
    g.fillStyle(ABILITIES.YELLOW.SYNCHRO_COLOR, 1);
    g.fillRect(x, y, PADDLE_WIDTH, PADDLE_HEIGHT);

    // Brillo interior para volumen, sin perder la forma de paleta.
    g.fillStyle(0xfff59a, 0.45);
    g.fillRect(x + 2, y + 2, PADDLE_WIDTH - 4, PADDLE_HEIGHT - 4);

    // Borde fino para lectura sobre el fondo.
    g.lineStyle(1, 0xfffde0, 0.85);
    g.strokeRect(x, y, PADDLE_WIDTH, PADDLE_HEIGHT);

    g.generateTexture(TEXTURE_KEY, width, height);
    g.destroy();
}

/**
 * Clon físico de Synchro. Es una paleta semitransparente que se coloca
 * delante de la paleta amarilla y se mueve en dirección vertical inversa.
 */
export class SynchroCloneEffect
{
    private readonly image: Phaser.Physics.Arcade.Image;
    private active = false;

    constructor (private readonly scene: Phaser.Scene)
    {
        ensureCloneTexture(scene);

        this.image = scene.physics.add.image(0, 0, TEXTURE_KEY);
        this.image.setDepth(4);
        this.image.setAlpha(0.9);
        this.image.setVisible(false);

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.setAllowGravity(false);
        body.setImmovable(true);
        body.setSize(PADDLE_WIDTH, PADDLE_HEIGHT, true);
        body.setCollideWorldBounds(true);
        body.enable = false;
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
        this.image.setAlpha(0.2);

        const body = this.image.body as Phaser.Physics.Arcade.Body;
        body.enable = true;
        body.setVelocity(0, 0);

        this.active = true;

        this.scene.tweens.add({
            targets: this.image,
            alpha: 0.92,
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
        this.image.setAlpha(0.9);
    }

    /** El clon sigue el movimiento inverso de la paleta dueña. */
    public follow (ownerPaddle: Phaser.Physics.Arcade.Image): void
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
        this.image.setAlpha(0.9);
        this.image.setVisible(false);
    }

    public destroy (): void
    {
        this.active = false;
        this.scene.tweens.killTweensOf(this.image);
        this.image.destroy();
    }
}
